# New account group storage

2026-12-30: isolated Supabase test passed (11 transactional checks, three old-client guard checks, real browser login and encrypted readback, test entry and photo after logout/login). Live database migration installed; six existing accounts, six legacy payloads and 42 group rows unchanged by migration. Registration remains closed. The separate test page uses a different Supabase project.

Test: `node review/new-account-groups/client.test.cjs`.

## Manual acceptance – 2027-01-01

- PASS: operator confirmed re-login on isolated test page; all seven groups decrypted, one synthetic entry and one synthetic photo recovered.
- Read-only database cross-check matched all seven revisions: entries and photos = 2; devices, strains, game, controlledVaping and settings = 1.
- The shared database has six fully initialized grouped accounts, zero partial groups (read-only structural check). This is not a full client/consent/security acceptance.
- Next release gate: verify versioned explicit cloud consent and withdrawal enforcement against the current grouped initialization path in an isolated test environment; no production change or registration opening authorized by this test.
