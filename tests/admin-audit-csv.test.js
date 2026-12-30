import test from 'node:test';
import assert from 'node:assert/strict';
import { createAdminAuditCsv } from '../lib/admin-audit-csv.js';

test('exports audit entries as correctly escaped and spreadsheet-safe CSV', () => {
  const csv = createAdminAuditCsv([{
    created_at: '2026-12-30T08:00:00.000Z',
    actor_email: '=owner@example.com',
    target_user_id: 'user-1',
    action: 'member.role_changed',
    details: { reason: '=1+1', note: 'A "quoted" reason' }
  }]);
  assert.equal(
    csv,
    '"Created at","Actor email","Target account ID","Action","Details"\r\n' +
    '"2026-12-30T08:00:00.000Z","\'=owner@example.com","user-1","member.role_changed","{""reason"":""=1+1"",""note"":""A \\""quoted\\"" reason""}"'
  );
});
