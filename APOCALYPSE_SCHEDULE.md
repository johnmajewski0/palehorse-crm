# Apocalypse shared trainer schedule (development)
 
Two applications, independent sign-ins. CRM owns trainer appointments, availability, classes, blocks and assignment approval. Apocalypse reads the same CRM calendar; it never creates a duplicate booking. Flexible training programs remain independent of paid appointments. Booked/available hours are schedule estimates, not time-clock or payroll records. No profile synchronization, shared inbox or SSO is included in this increment.

## Setup
1. Pull the integration branch in both repositories. Keep existing .env files and database volumes.
2. In the Apocalypse Supabase development project, apply migration 021_palehorse_schedule_identity.sql via SQL Editor; migration 020 must already be installed for administrative preview.
3. In CRM, ensure backend/migrations/003_apocalypse_identity_links.sql has already been applied. Set these values in CRM .env (not in Git):
   - APOCALYPSE_WEB_ORIGIN=http://localhost:5174
   - INTEGRATION_SUPABASE_URL=https://YOUR-PROJECT.supabase.co
   - INTEGRATION_SUPABASE_PUBLISHABLE_KEY=the same public key used in Apocalypse
4. Run docker compose up -d --build api frontend. Do not remove the database volume.
5. In Apocalypse apps/web/.env.local set VITE_CRM_URL=http://localhost:5173. Start its web app on port 5174 using npm run dev -- --port 5174 --strictPort from apps/web.
6. Approve trainer account mappings individually using the administrator-only host CLI. It requires the Supabase service-role key temporarily for verification; never save that key into Vite, the repository, or the normal CRM compose environment. Use preview first, review both names/emails, then rerun with --approve. Different login emails can be linked only by explicit approval. The operator must be authorized to act for the CRM owner/admin email supplied as the audit actor. Example PowerShell (from CRM root):

```powershell
$secret = Read-Host "Supabase service role key" -AsSecureString
$env:INTEGRATION_SUPABASE_SERVICE_KEY = [System.Net.NetworkCredential]::new("", $secret).Password
docker compose exec -T -e INTEGRATION_SUPABASE_SERVICE_KEY api python -m app.integration_link_trainer --crm-trainer CRM-TRAINER-UUID --apocalypse-trainer APOCALYPSE-TRAINER-UUID --approved-by OWNER-OR-ADMIN-EMAIL
# Review the displayed pair, then repeat the command with --approve if correct.
Remove-Item Env:INTEGRATION_SUPABASE_SERVICE_KEY
Remove-Variable secret
```

7. Sign into Apocalypse as that trainer and open Schedule; open CRM from the sidebar to change appointments. Changes are fetched when returning to Apocalypse, on Refresh, and every 60 seconds while Schedule is open. The link back from CRM appears on the desktop sidebar and mobile trainer More screen.
8. Verify an unlinked trainer cannot access schedule data. Use HTTPS, exact allowed origins and configured production URLs before deploying. The service-role key is not used by the live calendar endpoint. Supabase RPC identifies the active caller; CRM checks the approved mapping and active CRM trainer status on every request.

## Tests
From CRM root after the rebuild:
```
docker compose exec -T api python -m unittest discover -s tests -p test_integration_schedule.py
```
If the Docker image does not copy tests, run from backend in the local Python environment with requirements installed. Verify real appointments, free slots, classes, blocked periods, pending requests and week navigation against CRM. The existing CRM calendar is the authoritative feed; this does not introduce or repair all of CRM's scheduling rules. No actual worked-hour ledger is included.
