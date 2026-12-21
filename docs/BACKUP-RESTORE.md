# Backups and restore

## What is backed up, where, and for how long

| Backup | Schedule (Los Angeles) | Location | Retention |
|---|---|---|---|
| SQLite databases (`EP.DB`, `pbb.db`, `authentication.db`, `passkeys.db`) + `/etc/has-station` | 03:20 daily, and before each deployment | Server `/var/backups/has-station-sqlite` | Everything from the last 3 days, then the newest of each day to 14 days, then the newest of each week to 8 weeks |
| PostgreSQL `has_station` dump | 03:31 daily | Server `/var/backups/has-station` | 14 days |
| Excel / PBB reports export | 03:40 daily | Google Drive `HAS-STATION Server Backups` (daily + monthly) | Drive: 30 daily, 12 monthly. Server copy: 7 days |
| **Encrypted** SQLite + configuration + PostgreSQL (off-site) | 03:55 daily | Google Drive `HAS-STATION Server Backups/Encrypted Databases - …` | 30 daily, 12 monthly |
| Deployed source code | Each run of `scripts/backup-server.ps1` / `backup-server-git.sh` | GitHub `main`; server `/home/ubuntu/has-station-backups/source-*.tar.gz` | GitHub: all history. Server: newest 10 + newest per day for 30 days |

Server-side scripts and units are kept in `scripts/server-ops/` (installed to `/usr/local/sbin`,
`/etc/systemd/system` and `/home/ubuntu/has-station-backups/drive-backup-tools`).

## The off-site encryption key

The off-site archives are encrypted with GPG to key `3B48841D75CDBAF047720CC8A0837E3950CCCB0B`.
The server holds only the public key (`/etc/has-station-offsite/backup-public.asc`) and cannot
decrypt them. The private key is `C:\OracleSSH\has-station\db-backup-key\backup-PRIVATE-KEY-KEEP-SAFE.asc`
on the administrator PC. **Keep a second copy somewhere safe and separate from that PC**
(password manager / encrypted USB). Without it, the Drive archives cannot be restored.
Never upload the private key to the server, GitHub or Drive.

## Checking status

```bash
systemctl list-timers 'has-station-*'
cat /home/ubuntu/has-station-backups/drive-backup-tools/offsite-last-status.json
journalctl -u has-station-offsite-backup.service -n 50
```

## Restoring from the Drive encrypted archive

1. Download `HAS-STATION-DB-<timestamp>.tar.gz.gpg` from Drive to the administrator PC.
2. Decrypt (Git Bash):
   ```bash
   export GNUPGHOME=/c/OracleSSH/has-station/db-backup-key/gnupg   # or import the .asc key into a fresh GNUPGHOME
   gpg --output restore.tar.gz --decrypt HAS-STATION-DB-<timestamp>.tar.gz.gpg
   mkdir restore && tar -xzf restore.tar.gz -C restore
   ```
   The archive contains `<sqlite-timestamp>/` (four databases + `private-configuration/`),
   and `has_station-*.dump` / `globals-*.sql` when a PostgreSQL dump existed.
3. On the server, take a fresh backup first (`sudo /usr/local/sbin/has-station-sqlite-backup`),
   stop the app (`pm2 stop has-station`), copy the databases into `/var/lib/has-station/`
   (remove the old `-wal`/`-shm` files), restore configuration to `/etc/has-station/` if needed,
   then `pm2 start has-station` and check `https://has-station.com/api/ready`.
4. PostgreSQL: `pg_restore --clean --if-exists --dbname=has_station has_station-<ts>.dump` as the `postgres` user.

Restoring from the server's own `/var/backups/has-station-sqlite/<timestamp>/` is the same as step 3.
