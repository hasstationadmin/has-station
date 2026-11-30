# Server-first publishing; GitHub is a code backup

The live source is `/var/www/has-station` on `has-station.com`. GitHub is a backup of successfully deployed source; it is not a prerequisite for publishing. Do not run `git pull` in the live directory or overwrite newer server changes using an older local checkout.

## Server access

Connect from the local Windows computer over SSH as `ubuntu`:

```powershell
ssh -i "C:\OracleSSH\has-station\ssh-key-2026-11-08.key" ubuntu@159.54.164.192
```

The same identity and host are used by `scripts/backup-server.ps1`. Optionally add a host alias to `%USERPROFILE%\.ssh\config` so `ssh has-station` and `scp ... has-station:/path` work:

```
Host has-station
    HostName 159.54.164.192
    User ubuntu
    IdentityFile C:\OracleSSH\has-station\ssh-key-2026-11-08.key
    IdentitiesOnly yes
```

The private key stays only on the local computer; never commit it (`*.key` is ignored by `.gitignore`).

## Release steps

For each release:

1. Inspect current server changes and preserve them. Test the intended code locally.
2. Make a server code snapshot and run the existing SQLite backup service before changes.
3. Transfer only the intended source/build files directly with SSH/SCP. Install changed dependencies as needed. Restart `has-station` in PM2 only when needed.
4. Verify `/api/ready`, affected public resources, and the changed user flow. Restore the previous server code if release verification fails.
5. After successful deployment, run on the local Windows computer:

```powershell
powershell -ExecutionPolicy Bypass -File C:\HAS-STATION\scripts\backup-server.ps1
```

The backup script captures the current server source, checks it for changes during capture and common private-key/token patterns, then commits it to GitHub `main` from an isolated checkout. It does not upload local application code to the server, force-push, restart services, or include database files, private migration directories, `.env` files, private keys, dependencies or build caches. The intentionally public `.env.example` is included. The GitHub account must have repository write access.

`BACKUP-SNAPSHOT.json` records the capture time and SHA-256 of each backed-up source file. A GitHub failure does not undo or block a successful deployment; retry the backup afterward. It is a point-in-time backup, not continuous synchronization.

Production databases and secret configuration remain covered by the separate server backup process. The scheduled SQLite job includes `EP.DB`, `pbb.db`, `authentication.db` and `passkeys.db`. Keep configuration/credential backups private and outside GitHub.

The former live `.git` metadata is retained under `/home/ubuntu/has-station-backups/` for recovery, rather than being used as the deployment mechanism. No GitHub Actions deployment is configured by this workflow.

Recharge printing requires libreoffice-calc and fonts-liberation; PDF verification uses poppler-utils. Populated Excel worksheets are converted directly to Letter PDF in private temporary directories, removed after conversion.
