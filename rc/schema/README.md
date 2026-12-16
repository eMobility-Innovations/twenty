# RC CRM (rc.crm.fiszu.com) — sales pipeline fields

Youssef Kamel's (Remote Crew business development) prospect pipeline lives on **Opportunity**:

- **Stage** — 17 steps: New lead, Contacted, Follow-up sent, No reply, Replied – interested,
  Replied – not now, Replied – not interested, Referred, Meeting booked, Meeting held,
  No-show / rescheduled, Quote requested, Quote sent, Negotiation, Won, Lost, Do not contact.
  `NEW` keeps its value so the default stays valid.
- **Contact channel** (multi-select: LinkedIn, Email, Call)
- **Lost reason** (Price, Timing, Chose a competitor, No budget, No need, Other) — provisional, to confirm with Youssef
- **Do-not-contact reason** (Wrong person, Bounced, Unsubscribed)
- **Referred to** (text)

Stage changes are already recorded by Twenty's timeline, which the RC outreach dashboard
(Redmine #29815) reads for meetings / quotes.

`sales-pipeline.cjs` is idempotent. It also destroys Twenty's demo seed records, selected
only by the seed batch's exact `createdAt` stamp (never by name or proximity).

## Apply (on CT175, `pangolin ssh 001esc-ct175.ssh`)

```sh
S=twenty-rc-server-1; P=/app/packages/twenty-server
sudo docker exec twenty-rc-db-1 pg_dump -U postgres -d default | gzip | sudo tee /root/backups/twenty-rc/pre-$(date -u +%Y%m%dT%H%M%SZ).sql.gz >/dev/null
sudo docker cp temp-admin-key.cjs $S:$P/key.js; sudo docker cp sales-pipeline.cjs $S:$P/apply.js
sudo docker exec -w $P $S node key.js create     # 1-hour Admin API key, token kept in the container's /tmp only
sudo docker exec -w $P $S node apply.js
sudo docker exec -w $P $S node key.js revoke     # always revoke afterwards
sudo docker exec -u 0 $S rm -f $P/key.js $P/apply.js
```

Applied 2026-12-14 (backup `/root/backups/twenty-rc/pre-sales-fields-20261214T095530Z.sql.gz`).
