# 5G IoT Authentication & Security Framework

A local, software-only cybersecurity demonstration for virtual IoT devices in a **Simulated 5G Network**. No sensors, boards, paid APIs, real 5G core, or real network attacks are required.

## Features
- React + Tailwind responsive cybersecurity dashboard with Recharts
- FastAPI REST API and SQLite persistence
- Virtual device registration, status control, and demo mode
- SHA-256 credential digests, random nonce, timestamps, token sessions
- AES-256-GCM authenticated encryption for simulated sensor packets
- Safe simulated replay, brute-force, DoS-rate, and fake-device scenarios
- Rule-based risk score and Allow / Monitor / Restrict / Block responses
- Security logs, risk analysis, network metrics, and reset

## Architecture
React dashboard -> FastAPI REST API -> SQLite device/session/event/packet tables. The 5G layer is represented in software only. Attack simulations update synthetic counters and events; they do not generate network traffic against real systems.

## Requirements
- Python 3.10+
- Node.js 18+

## Run backend
```bash
cd backend
python -m venv .venv
# Windows PowerShell: .venv\Scripts\Activate.ps1
# macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
uvicorn main:app --reload --host 127.0.0.1 --port 8000
```
API docs: http://127.0.0.1:8000/docs

## Run frontend (new terminal)
```bash
cd frontend
npm install
npm run dev
```
Open http://localhost:5173

## Demo instructions
1. Start backend and frontend.
2. Select **Demo Mode** to create virtual devices, sessions, and sample events.
3. Open Virtual Devices to add or block/unblock a device.
4. Use Authentication to authenticate a registered device.
5. Use Network Monitor to send sample data through AES-256-GCM encryption/decryption. Demo devices use the secret `DemoSecret!2026`.
6. Open Attack Simulator and choose Replay, Brute Force, DoS, or Fake Device.
7. Inspect Risk Analysis and Security Logs.
8. Use Reset to clear all simulation records.

## API endpoints
- `GET /api/health`
- `GET /api/dashboard`
- `GET /api/devices`
- `POST /api/devices`
- `DELETE /api/devices/{device_id}`
- `POST /api/devices/{device_id}/authenticate`
- `POST /api/devices/{device_id}/block`
- `POST /api/devices/{device_id}/unblock`
- `POST /api/communication/send`
- `POST /api/attacks/simulate`
- `GET /api/logs`
- `GET /api/risk`
- `POST /api/demo`
- `POST /api/reset`

## Database structure
- `devices`: identity, type, IP, SHA-256 secret digest, status, counters and risk
- `sessions`: SHA-256 token digest, device, creation/expiry, active flag
- `logs`: timestamped security events and actions
- `packets`: simulated encrypted packets and transfer size
- `used_nonces`: nonce reuse tracking

## Security notes and limitations
- Never use demo secrets or this in-memory AES key strategy for production.
- Session tokens are generated with secure randomness and only their hashes are stored. The demo UI displays the token once.
- AES-256-GCM provides confidentiality and integrity for packet payloads. SHA-256 is used for the demonstration credential digest; production authentication should use a dedicated password/key derivation design and a formally reviewed challenge-response protocol.
- This is an academic simulation, not a production-grade 5G implementation. Risk scoring is rule-based, metrics are simulated, and performance has not been benchmarked.
