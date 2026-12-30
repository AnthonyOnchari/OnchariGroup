const csvCell = (value) => {
  let text = value == null
    ? ''
    : typeof value === 'string'
      ? value
      : JSON.stringify(value);
  if (/^[\s]*[=+\-@]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
};

export const createAdminAuditCsv = (entries) => {
  const rows = [
    ['Created at', 'Actor email', 'Target account ID', 'Action', 'Details'],
    ...entries.map((entry) => [
      entry.created_at,
      entry.actor_email,
      entry.target_user_id,
      entry.action,
      entry.details
    ])
  ];
  return rows.map((row) => row.map(csvCell).join(',')).join('\r\n');
};
