# Uploads and Storage

## What is on disk

| Path | Holds | Keep? |
|---|---|---|
| `UPLOAD_DIR` (default `storage/uploads/`), folder `documents/` | Uploaded documents | Yes: back it up |
| `UPLOAD_DIR`, folder `photos/` | The photos people put on their own accounts (My Profile) | Yes: back it up |
| `storage/mail/` (`MAIL_DIR`) | Development e-mail, written when there is no `SMTP_HOST` | No. It holds reset codes: never use it on a real system |
| `PDF_TEMP_DIR`, or the system's temporary folder | The bundled Chromium and its profile | No |

**My Profile** is the only screen that uploads a file. The checks for documents and Excel workbooks are in place
(`src/middleware/upload.js`) for the modules that will.

## The upload rules

- Documents: PDF, JPG, PNG, WebP, DOC or DOCX, at most `MAX_DOC_SIZE_MB` (15).
- Excel: `.xlsx`, at most `MAX_EXCEL_SIZE_MB` (10), read in memory and not kept.
- A photo: the person picks a JPG, PNG or WebP of at most 5 MB; only the square JPEG the browser draws from it is
  sent and kept (at most 5 MB, checked by content). Whatever sends it, the server keeps only the picture: no location,
  camera details, comment or thumbnail. The old file is removed when a new one is saved.
- The content must match the type, not only the name. A document is stored under a random name.
- The folder is outside `public/`: files are served only by signed-in routes.

## Back up and restore

With Docker the files are in the volume `navy_ledger_uploads`, mounted at `/app/storage/uploads`.

```bash
docker compose exec -T app tar -C /app/storage -czf - uploads > uploads-backup.tar.gz
docker compose exec -T app tar -C /app/storage -xzf - < uploads-backup.tar.gz
```

Without Docker, copy the `UPLOAD_DIR` folder. Take it at the same time as the database backup, and restore the pair.

## Problems

| You see | Check |
|---|---|
| Uploads or e-mail files fail with a permission error in the log | The folder belongs to the user the server runs as (`node` in the Docker image) |
| The disk is full | `df -h`; logs and old backups first. Never delete from `documents/` by hand |
| Files are gone after a redeploy | The upload folder was inside the container or the release folder: use a volume or a fixed `UPLOAD_DIR` |
| Printouts fail after a disk clean-up | [Printouts fail](incident-troubleshooting.md#printouts-fail) |
