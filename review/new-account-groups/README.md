# New account group storage

2026-12-30: isolated Supabase test passed (11 transactional checks, three old-client guard checks, real browser login and encrypted readback, test entry and photo after logout/login). Live database migration installed; six existing accounts, six legacy payloads and 42 group rows unchanged by migration. Registration remains closed. The separate test page uses a different Supabase project.

Test: `node review/new-account-groups/client.test.cjs`.
