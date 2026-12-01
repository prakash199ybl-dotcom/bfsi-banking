const models = require('../models');
const { ApiError } = require('../middleware/errorHandler');
const { sha256 } = require('../utils/crypto');
const notificationService = require('./notification.service');

const { User, KycSubmission } = models;
const UUID_PATTERN = /^[0-9a-f-]{36}$/i;

function mapSubmission(row, user = null) {
  return {
    id: row.id,
    full_name: row.full_name,
    document_type: row.document_type,
    document_number: `••••${row.document_number_last4}`,
    status: row.status,
    review_note: row.review_note,
    reviewed_at: row.reviewed_at,
    created_at: row.createdAt,
    ...(user ? { user: { id: user.id, name: user.name, email: user.email, kyc_status: user.kyc_status } } : {}),
  };
}

async function submit(userId, { document_type, document_number, full_name }) {
  const user = await User.findByPk(userId);
  if (!user) throw new ApiError(404, 'User not found');
  if (user.kyc_status === 'verified') throw new ApiError(409, 'Your KYC is already verified');

  const pending = await KycSubmission.findOne({ where: { user_id: userId, status: 'pending' } });
  if (pending) throw new ApiError(409, 'You already have a KYC submission under review');

  const normalized = String(document_number).toUpperCase().replace(/\s+/g, '');
  const submission = await KycSubmission.create({
    user_id: userId,
    full_name,
    document_type,
    document_number_last4: normalized.slice(-4),
    document_number_hash: sha256(normalized),
  });

  if (user.kyc_status !== 'pending') await user.update({ kyc_status: 'pending' });
  return mapSubmission(submission);
}

async function status(userId) {
  const user = await User.findByPk(userId);
  if (!user) throw new ApiError(404, 'User not found');

  const latest = await KycSubmission.findOne({
    where: { user_id: userId },
    order: [['createdAt', 'DESC']],
  });

  return { kyc_status: user.kyc_status, submission: latest ? mapSubmission(latest) : null };
}

async function listForCompliance({ status: statusFilter = 'pending' }) {
  const rows = await KycSubmission.findAll({
    where: statusFilter && statusFilter !== 'all' ? { status: statusFilter } : undefined,
    include: [{ model: User, attributes: ['id', 'name', 'email', 'kyc_status'] }],
    order: [['createdAt', 'ASC']],
    limit: 100,
  });
  return rows.map((row) => mapSubmission(row, row.User));
}

async function review(reviewerId, id, { action, note }) {
  if (!UUID_PATTERN.test(String(id))) throw new ApiError(404, 'Submission not found');
  const submission = await KycSubmission.findByPk(id);
  if (!submission) throw new ApiError(404, 'Submission not found');
  if (submission.status !== 'pending') throw new ApiError(409, 'This submission has already been reviewed');

  const approved = action === 'approve';
  await submission.update({
    status: approved ? 'approved' : 'rejected',
    reviewer_id: reviewerId,
    review_note: note || null,
    reviewed_at: new Date(),
  });
  await User.update({ kyc_status: approved ? 'verified' : 'rejected' }, { where: { id: submission.user_id } });

  await notificationService.push({
    userId: submission.user_id,
    type: 'security',
    title: approved ? 'KYC approved' : 'KYC rejected',
    body: approved
      ? 'Your identity verification is complete. You can now use all banking features without limits.'
      : `Your KYC submission was rejected.${note ? ` Reason: ${note}` : ' Please resubmit with valid documents.'}`,
  });

  return mapSubmission(submission);
}

module.exports = { submit, status, listForCompliance, review, mapSubmission };
