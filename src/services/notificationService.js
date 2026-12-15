const { query } = require('../db/pool');

async function createNotification({ userId, title, message, type = 'info', relatedKhorRorId = null }) {
  if (!userId) return;
  await query(
    `INSERT INTO notifications (user_id, title, message, type, related_khor_ror_id)
     VALUES ($1, $2, $3, $4, $5)`,
    [userId, title, message, type, relatedKhorRorId]
  );
}

async function logAudit({ actorId, action, entityType, entityId = null, details = {}, ipAddress = null }) {
  await query(
    `INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, details, ip_address)
     VALUES ($1, $2, $3, $4, $5::jsonb, $6)`,
    [actorId, action, entityType, entityId, JSON.stringify(details), ipAddress]
  );
}

module.exports = { createNotification, logAudit };
