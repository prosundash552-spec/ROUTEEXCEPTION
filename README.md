# ROUTEEXCEPTION Demo
A local demo for investigating last-mile shipment exceptions.

## Requirements
- Node.js 20.19+ or 22.12+
- npm

## Run the backend
Open a VS Code terminal:
```powershell
cd backend
npm.cmd install
npm.cmd run dev
```
Backend: http://localhost:5000/api/health

## Run the frontend
Open a second VS Code terminal:
```powershell
cd frontend
npm.cmd install
npm.cmd run dev
```
Open the URL printed by Vite (normally http://localhost:5173).

This starter uses local sample data and deterministic demo rules. It does not pretend to call an AI model. Nexus AI integration can be added after its exact API endpoint and model details are verified.
