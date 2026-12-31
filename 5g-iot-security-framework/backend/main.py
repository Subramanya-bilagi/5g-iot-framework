from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from typing import Optional
from datetime import datetime, timezone, timedelta
from pathlib import Path
import sqlite3, hashlib, secrets, json, os, time, random, base64, hmac
from cryptography.hazmat.primitives.ciphers.aead import AESGCM

DB_PATH = Path(__file__).with_name("security.db")
app = FastAPI(title="5G IoT Authentication & Security Framework", version="1.0.0")
app.add_middleware(CORSMiddleware, allow_origins=["http://localhost:5173","http://127.0.0.1:5173"], allow_credentials=True, allow_methods=["*"], allow_headers=["*"])

DEVICE_TYPES = ["Smart Meter", "Health Sensor", "Traffic Sensor", "Smart Camera", "Vehicle Sensor"]
ATTACKS = {"replay":"Replay Attack","brute_force":"Brute-Force Attack","dos":"DoS Attack","fake_device":"Fake/Unauthorized Device"}
AES_KEY = AESGCM.generate_key(bit_length=256)  # demo-only in-memory key; replace with managed persistent key for production
attempts = {}

def now(): return datetime.now(timezone.utc).isoformat()
def conn():
    c=sqlite3.connect(DB_PATH); c.row_factory=sqlite3.Row; return c
def init_db():
    with conn() as c:
        c.executescript("""
        CREATE TABLE IF NOT EXISTS devices(id TEXT PRIMARY KEY, name TEXT, type TEXT, ip TEXT, secret_hash TEXT, created_at TEXT, status TEXT DEFAULT 'registered', risk INTEGER DEFAULT 0, last_activity TEXT, failures INTEGER DEFAULT 0, replays INTEGER DEFAULT 0, requests INTEGER DEFAULT 0, trust INTEGER DEFAULT 0);
        CREATE TABLE IF NOT EXISTS sessions(token_hash TEXT PRIMARY KEY, device_id TEXT, created_at TEXT, expires_at TEXT, active INTEGER DEFAULT 1);
        CREATE TABLE IF NOT EXISTS logs(id INTEGER PRIMARY KEY AUTOINCREMENT, timestamp TEXT, device_id TEXT, event_type TEXT, severity TEXT, description TEXT, risk INTEGER, action TEXT);
        CREATE TABLE IF NOT EXISTS packets(id INTEGER PRIMARY KEY AUTOINCREMENT, timestamp TEXT, device_id TEXT, nonce TEXT, ciphertext TEXT, bytes INTEGER, data_type TEXT DEFAULT 'Power consumption', payload TEXT DEFAULT '');
        CREATE TABLE IF NOT EXISTS used_nonces(nonce TEXT PRIMARY KEY, device_id TEXT, timestamp TEXT);
        """)
        try: c.execute("ALTER TABLE packets ADD COLUMN data_type TEXT DEFAULT 'Power consumption'")
        except Exception: pass
        try: c.execute("ALTER TABLE packets ADD COLUMN payload TEXT DEFAULT ''")
        except Exception: pass
init_db()

def log_event(device_id, event_type, severity, description, risk=0, action="Logged"):
    with conn() as c: c.execute("INSERT INTO logs(timestamp,device_id,event_type,severity,description,risk,action) VALUES(?,?,?,?,?,?,?)",(now(),device_id,event_type,severity,description,int(risk),action))
def device_row(device_id):
    with conn() as c: r=c.execute("SELECT * FROM devices WHERE id=?",(device_id,)).fetchone()
    return dict(r) if r else None
def public_device(d):
    if not d: return None
    d=dict(d); d.pop("secret_hash",None); d["secret_configured"]=True
    return d
def calc_risk(d):
    score=min(100, d["failures"]*8 + d["replays"]*25 + max(0,d["requests"]-20)*2 + d["trust"]*5)
    level="LOW" if score<=30 else "MEDIUM" if score<=60 else "HIGH" if score<=80 else "CRITICAL"
    action="Allow" if score<=30 else "Monitor" if score<=60 else "Restrict" if score<=80 else "Block"
    return score,level,action
def update_risk(device_id):
    d=device_row(device_id)
    if not d: return 0
    score,level,action=calc_risk(d)
    status=d["status"]
    if score>=81: status="blocked"
    elif status not in ("blocked",): status="authenticated" if status=="authenticated" else "registered"
    with conn() as c: c.execute("UPDATE devices SET risk=?,status=? WHERE id=?",(score,status,device_id))
    return score

class RegisterBody(BaseModel):
    name: str = Field(min_length=2,max_length=80)
    type: str
    ip: Optional[str] = "10.5.0.10"
    secret: str = Field(min_length=8,max_length=128)
class AuthBody(BaseModel):
    device_id: str
    secret: str
class SensorBody(BaseModel):
    device_id: Optional[str] = None
    id: Optional[str] = None
    data_type: Optional[str] = None
    type: Optional[str] = None
    value: float = 42.5
class AttackBody(BaseModel):
    attack_type: str
    target_device_id: Optional[str] = None
    threshold: int = Field(default=5,ge=3,le=20)

@app.get("/api/health")
def health(): return {"status":"ok","mode":"simulated","database":"SQLite"}
@app.get("/api/devices")
def list_devices():
    with conn() as c: rows=c.execute("SELECT * FROM devices ORDER BY created_at DESC").fetchall()
    return [public_device(dict(r)) for r in rows]
@app.post("/api/devices")
def register(body:RegisterBody):
    if body.type not in DEVICE_TYPES: raise HTTPException(400,"Unsupported device type")
    did="IOT-"+secrets.token_hex(4).upper()
    secret_hash=hashlib.sha256(body.secret.encode()).hexdigest()
    with conn() as c: c.execute("INSERT INTO devices(id,name,type,ip,secret_hash,created_at,status,last_activity) VALUES(?,?,?,?,?,?,?,?)",(did,body.name,body.type,body.ip,secret_hash,now(),"registered",now()))
    log_event(did,"Device Registration","INFO","Virtual IoT device registered.",0,"Registered")
    return public_device(device_row(did))
@app.delete("/api/devices/{device_id}")
def delete_device(device_id:str):
    if not device_row(device_id): raise HTTPException(404,"Device not found")
    with conn() as c:
        c.execute("DELETE FROM devices WHERE id=?",(device_id,)); c.execute("DELETE FROM sessions WHERE device_id=?",(device_id,))
    log_event(device_id,"Device Removal","INFO","Virtual device removed.",0,"Removed")
    return {"ok":True}
@app.post("/api/devices/{device_id}/authenticate")
def authenticate(device_id:str, body:AuthBody):
    if body.device_id != device_id: raise HTTPException(400,"Device ID mismatch")
    d=device_row(device_id)
    if not d:
        log_event(device_id,"Fake Device","HIGH","Authentication attempted by unregistered device.",90,"Rejected")
        raise HTTPException(401,"Unregistered device rejected")
    key=(device_id,d["ip"]); t=time.time()
    arr=[x for x in attempts.get(key,[]) if t-x<60]; attempts[key]=arr
    if len(arr)>=10: raise HTTPException(429,"Rate limit exceeded; wait one minute")
    arr.append(t)
    if d["status"]=="blocked": raise HTTPException(403,"Device is blocked")
    if not hmac.compare_digest(d["secret_hash"],hashlib.sha256(body.secret.encode()).hexdigest()):
        with conn() as c: c.execute("UPDATE devices SET failures=failures+1,last_activity=? WHERE id=?",(now(),device_id))
        risk=update_risk(device_id); log_event(device_id,"Authentication Failure","MEDIUM","Credential verification failed.",risk,"Rejected")
        raise HTTPException(401,"Invalid credentials")
    nonce=secrets.token_urlsafe(24); timestamp=datetime.now(timezone.utc)
    with conn() as c:
        c.execute("INSERT INTO used_nonces(nonce,device_id,timestamp) VALUES(?,?,?)",(nonce,device_id,now()))
        c.execute("UPDATE devices SET status='authenticated',last_activity=?,trust=MAX(0,trust-1) WHERE id=?",(now(),device_id))
    token=secrets.token_urlsafe(32); token_hash=hashlib.sha256(token.encode()).hexdigest()
    with conn() as c: c.execute("INSERT INTO sessions(token_hash,device_id,created_at,expires_at,active) VALUES(?,?,?,?,1)",(token_hash,device_id,now(),(timestamp+timedelta(hours=1)).isoformat()))
    risk=update_risk(device_id); log_event(device_id,"Authentication Success","INFO",f"Challenge-response passed; nonce {nonce[:8]}… validated.",risk,"Session Issued")
    return {"authenticated":True,"device_id":device_id,"session_token":token,"nonce":nonce,"timestamp":timestamp.isoformat(),"expires_in_seconds":3600,"risk_score":risk}
@app.post("/api/communication/send")
def send_data(body:SensorBody):
    did = body.device_id or body.id
    if not did:
        raise HTTPException(400, "Device ID is required")
    d=device_row(did)
    if not d: raise HTTPException(404, f"Device '{did}' not found")
    if d["status"]!="authenticated": raise HTTPException(403, f"Device '{d.get('name', did)}' is not authenticated (status: {d['status']}). Authenticate device before sending data.")
    data_type = body.data_type or body.type or "Power consumption"
    payload_obj = {"type":data_type,"value":body.value,"device_id":did,"timestamp":now()}
    payload=json.dumps(payload_obj).encode()
    aes=AESGCM(AES_KEY); nonce=secrets.token_bytes(12); ciphertext=aes.encrypt(nonce,payload,None)
    packet=base64.b64encode(nonce+ciphertext).decode()
    nonce_b64=base64.b64encode(nonce).decode()
    with conn() as c:
        c.execute("INSERT INTO packets(timestamp,device_id,nonce,ciphertext,bytes,data_type,payload) VALUES(?,?,?,?,?,?,?)",(now(),did,nonce_b64,packet,len(packet),data_type,json.dumps(payload_obj)))
        c.execute("UPDATE devices SET requests=requests+1,last_activity=? WHERE id=?",(now(),did))
    decrypted=aes.decrypt(nonce,ciphertext,None).decode()
    score=update_risk(did)
    log_event(did,"Encrypted Transmission","INFO",f"AES-256-GCM packet ({len(packet)} bytes, {data_type}) transmitted successfully.",score,"Forwarded")
    return {"device_id":did,"device_name":d.get("name", did),"data_type":data_type,"original_data":payload_obj,"encrypted_packet":packet,"algorithm":"AES-256-GCM","simulated_network":"Simulated 5G Network","decrypted_data":json.loads(decrypted),"bytes_transferred":len(packet),"latency_ms":round(random.uniform(8,32),2),"risk_score":score,"timestamp":now(),"nonce":nonce_b64}

@app.get("/api/packets")
def list_packets(limit:int=Query(25,ge=1,le=100)):
    with conn() as c:
        rows=c.execute("""
            SELECT p.*, d.name as device_name, d.type as device_type
            FROM packets p
            LEFT JOIN devices d ON p.device_id = d.id
            ORDER BY p.id DESC LIMIT ?
        """, (limit,)).fetchall()
    result=[]
    aes=AESGCM(AES_KEY)
    for r in rows:
        item=dict(r)
        if not item.get("payload"):
            try:
                raw=base64.b64decode(item["ciphertext"])
                item["payload"]=aes.decrypt(raw[:12],raw[12:],None).decode()
            except Exception:
                item["payload"]="{}"
        try:
            item["parsed_payload"]=json.loads(item["payload"]) if isinstance(item["payload"],str) else item["payload"]
        except Exception:
            item["parsed_payload"]=None
        result.append(item)
    return result
@app.post("/api/attacks/simulate")
def attack(body:AttackBody):
    kind=body.attack_type
    if kind not in ATTACKS: raise HTTPException(400,"Unknown attack type")
    target=body.target_device_id
    if kind=="fake_device" or not target or not device_row(target):
        fake="FAKE-"+secrets.token_hex(3).upper()
        log_event(fake,ATTACKS[kind],"HIGH","Unregistered identity attempted to access the simulated network.",95,"Rejected")
        return {"ok":True,"attack":ATTACKS[kind],"target":fake,"result":"Rejected: device is not registered","risk_score":95,"action":"Block"}
    d=device_row(target)
    if kind=="replay":
        with conn() as c: c.execute("UPDATE devices SET replays=replays+1,trust=trust+1 WHERE id=?",(target,))
        result="Captured request replay rejected: nonce/timestamp is already used or stale."
    elif kind=="brute_force":
        with conn() as c: c.execute("UPDATE devices SET failures=failures+?,trust=trust+9 WHERE id=?",(body.threshold,target))
        result=f"Simulated {body.threshold} failed credential attempts; threshold monitoring activated."
    elif kind=="dos":
        with conn() as c: c.execute("UPDATE devices SET requests=requests+?,trust=trust+2 WHERE id=?",(body.threshold*10,target))
        result=f"Simulated high request rate ({body.threshold*10} requests); rate limiting applied."
    score=update_risk(target); action="Block" if score>=81 else "Restrict" if score>=61 else "Monitor" if score>=31 else "Allow"
    if kind=="brute_force" and body.threshold>=5:
        with conn() as c: c.execute("UPDATE devices SET status='blocked' WHERE id=?",(target,))
        action="Block"
    if kind=="dos" and score>=61: action="Restrict" if score<81 else "Block"
    log_event(target,ATTACKS[kind],"CRITICAL" if score>=81 else "HIGH",result,score,action)
    return {"ok":True,"attack":ATTACKS[kind],"target":target,"result":result,"risk_score":score,"action":action}
@app.post("/api/devices/{device_id}/block")
def block_device(device_id:str):
    if not device_row(device_id): raise HTTPException(404,"Device not found")
    with conn() as c: c.execute("UPDATE devices SET status='blocked' WHERE id=?",(device_id,)); c.execute("UPDATE sessions SET active=0 WHERE device_id=?",(device_id,))
    log_event(device_id,"Manual Block","HIGH","Device blocked by operator.",device_row(device_id)["risk"],"Block")
    return {"ok":True,"status":"blocked"}
@app.post("/api/devices/{device_id}/unblock")
def unblock_device(device_id:str):
    if not device_row(device_id): raise HTTPException(404,"Device not found")
    with conn() as c: c.execute("UPDATE devices SET status='registered',failures=0,replays=0,trust=0 WHERE id=?",(device_id,))
    log_event(device_id,"Manual Unblock","INFO","Device unblocked by operator.",device_row(device_id)["risk"],"Unblock")
    return {"ok":True,"status":"registered"}
@app.get("/api/logs")
def logs(device_id:Optional[str]=None,severity:Optional[str]=None,event_type:Optional[str]=None,limit:int=Query(200,ge=1,le=1000)):
    q="SELECT * FROM logs WHERE 1=1"; args=[]
    if device_id: q+=" AND device_id=?"; args.append(device_id)
    if severity: q+=" AND severity=?"; args.append(severity)
    if event_type: q+=" AND event_type LIKE ?"; args.append("%"+event_type+"%")
    q+=" ORDER BY id DESC LIMIT ?"; args.append(limit)
    with conn() as c: return [dict(r) for r in c.execute(q,args).fetchall()]
@app.get("/api/dashboard")
def dashboard():
    with conn() as c:
        ds=[dict(r) for r in c.execute("SELECT * FROM devices").fetchall()]
        log_count=c.execute("SELECT COUNT(*) FROM logs").fetchone()[0]
        sessions=c.execute("SELECT COUNT(*) FROM sessions WHERE active=1").fetchone()[0]
        packets=c.execute("SELECT COUNT(*) FROM packets").fetchone()[0]
        bytes_=c.execute("SELECT COALESCE(SUM(bytes),0) FROM packets").fetchone()[0]
        recent=[dict(r) for r in c.execute("SELECT * FROM logs ORDER BY id DESC LIMIT 6").fetchall()]
    return {"total_devices":len(ds),"authenticated_devices":sum(d["status"]=="authenticated" for d in ds),"active_sessions":sessions,"suspicious_devices":sum(d["risk"]>=31 and d["status"]!="blocked" for d in ds),"blocked_devices":sum(d["status"]=="blocked" for d in ds),"total_events":log_count,"packet_count":packets,"bytes_transferred":bytes_,"risk_distribution":[{"name":n,"value":sum((0<=d["risk"]<=30) if n=="LOW" else (31<=d["risk"]<=60) if n=="MEDIUM" else (61<=d["risk"]<=80) if n=="HIGH" else (81<=d["risk"]<=100) for d in ds)} for n in ["LOW","MEDIUM","HIGH","CRITICAL"]],"recent_alerts":recent,"request_rate":round(random.uniform(2,18),1),"avg_latency_ms":round(random.uniform(8,30),1),"network_label":"Simulated 5G Network"}
@app.get("/api/risk")
def risk():
    ds=[public_device(d) for d in list_devices()]
    return {"devices":ds,"distribution":dashboard()["risk_distribution"],"total_failures":sum(d["failures"] for d in ds),"suspicious_devices":sorted(ds,key=lambda x:x["risk"],reverse=True)[:5]}
@app.post("/api/demo")
def demo():
    created=[]
    existing=list_devices()
    if not existing:
        specs=[("Smart Meter 01","Smart Meter","10.5.0.11"),("Health Sensor 02","Health Sensor","10.5.0.12"),("Traffic Sensor 03","Traffic Sensor","10.5.0.13"),("Smart Camera 04","Smart Camera","10.5.0.14"),("Vehicle Sensor 05","Vehicle Sensor","10.5.0.15")]
        for name,typ,ip in specs:
            d=register(RegisterBody(name=name,type=typ,ip=ip,secret=secrets.token_urlsafe(12))); created.append(d)
    for d in list_devices():
        if d["status"]!="blocked":
            try: authenticate(d["id"],AuthBody(device_id=d["id"],secret="demo-secret-not-known"))
            except Exception: pass
    # Reauthenticate demo devices with the known secret hash configured at creation in the demo path
    # For deterministic demo credentials, set demo device hashes to a demo-only secret and authenticate.
    for d in list_devices():
        with conn() as c: c.execute("UPDATE devices SET secret_hash=? WHERE id=?",(hashlib.sha256(b"DemoSecret!2026").hexdigest(),d["id"]))
        try: authenticate(d["id"],AuthBody(device_id=d["id"],secret="DemoSecret!2026"))
        except Exception: pass
    ds=list_devices()
    if ds:
        try: attack(AttackBody(attack_type="replay",target_device_id=ds[0]["id"]))
        except Exception: pass
        if len(ds)>1:
            try: attack(AttackBody(attack_type="brute_force",target_device_id=ds[1]["id"],threshold=5))
            except Exception: pass
        # Generate sample encrypted sensor packets from authenticated devices
        for d in ds:
            row = device_row(d["id"])
            if row and row["status"] == "authenticated":
                try:
                    val = round(random.uniform(21.4, 98.6), 1)
                    dtype = "Power consumption" if "Meter" in row["name"] else "Heart rate" if "Health" in row["name"] else "Traffic level"
                    send_data(SensorBody(device_id=row["id"], data_type=dtype, value=val))
                except Exception:
                    pass
        log_event("NETWORK","Demo Mode","INFO","Demo data generated for simulated traffic and security events.",0,"Demo")
    return {"ok":True,"created":len(created),"message":"Demo devices, sessions and simulated security events are ready.","devices":list_devices()}
@app.post("/api/reset")
def reset():
    with conn() as c:
        for table in ["devices","sessions","logs","packets","used_nonces"]: c.execute(f"DELETE FROM {table}")
        try: c.execute("DELETE FROM sqlite_sequence WHERE name IN ('logs','packets')")
        except sqlite3.OperationalError: pass
    attempts.clear()
    return {"ok":True,"message":"Simulation reset successfully."}
