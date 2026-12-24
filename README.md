# UGN.AI

A community-driven Filipino Sign Language dictionary prototype. The name
combines the Tagalog word *ugnay* with AI.

The local demo includes bilingual search, filters, versioned sample data,
and two abstract playback clips. All review statuses are simulated.
The clips contain no FSL instruction.

## Quick start

From the repository root with Node.js 24 and npm in PowerShell, run

```powershell
Set-Location apps/web
npm.cmd install
npm.cmd run db:setup
npm.cmd run dev
```

Open http://127.0.0.1:3000 and search for **Kumusta** or **Light**.
The default SQLite preview needs no external services.

- [Setup, checks, and owner handoff](docs/handoff.md)
- [Project knowledge index](docs/README.md)
- [Change history and troubleshooting](docs/logs/README.md)
- [Database diagram](docs/schema.md)
- [Development plan](docs/development-plan.md)
