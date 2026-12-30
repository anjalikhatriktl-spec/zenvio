import crypto from 'node:crypto';
import path from 'node:path';
import { Router } from 'express';
import multer from 'multer';
import { UPLOADS_DIR } from '../../db.ts';
import {
  forbidClientRole,
  requireAdminOnlyAccess,
  requirePasswordReady,
  requireSuperAdminClearance,
  requireZenvioAuth,
  requireZenvioPermission,
  resolveSessionFromRequest,
  zenvioRateLimit,
  type ZenvioAuthedRequest,
} from '../middleware/zenvioAuth.ts';
import {
  changeAccountStatusHandler,
  changePasswordHandler,
  completeFirstLoginPassword,
  completePasswordResetHandler,
  createManagedUserHandler,
  firebaseGoogleLoginHandler,
  getAuthConfigHandler,
  getAuthSession,
  issueTempPasswordHandler,
  loginToPortal,
  logoutPortal,
  requestPasswordResetHandler,
  resendAccountSetupHandler,
  updateMemberHandler,
} from '../controllers/authController.ts';
import {
  addSocialAccountHandler,
  connectFirebaseHandler,
  connectRenderHandler,
  createAgencyHandler,
  disconnectFirebaseHandler,
  disconnectRenderHandler,
  getClientAnalyticsHandler,
  getFirebasePublicConfigHandler,
  getInfrastructureStatusHandler,
  getOAuthReadinessList,
  getWorkspaceBootstrap,
  initiateOAuthConnectHandler,
  listRenderDeploysHandler,
  mongoMigrateHandler,
  oauthCallbackHandler,
  refreshSocialAccountHandler,
  removeSocialAccountHandler,
  replySupportTicketHandler,
  saveClientHandler,
  submitSupportTicketHandler,
  testFirebaseHandler,
  testRenderHandler,
  toggleArchiveClientHandler,
  triggerRenderDeployHandler,
  updateAgencyPlanHandler,
  updateAgencyStatusHandler,
} from '../controllers/clientController.ts';
import {
  addExpenseHandler,
  addTaskCommentHandler,
  createCampaignHandler,
  createInvoiceHandler,
  createProjectHandler,
  createTaskHandler,
  createThreadHandler,
  deleteMediaHandler,
  deletePostHandler,
  downloadMediaHandler,
  duplicatePostHandler,
  markAllNotificationsReadHandler,
  markInvoicePaidHandler,
  markNotificationReadHandler,
  renameMediaHandler,
  reschedulePostHandler,
  reviewPostHandler,
  saveAIOutputHandler,
  sendThreadMessageHandler,
  toggleMilestoneHandler,
  triggerSchedulerTickHandler,
  updateProfileHandler,
  updateTaskStatusHandler,
  updateWorkspaceSettingsHandler,
  uploadMediaHandler,
  upsertPostHandler,
  zenvioAiGenerateHandler,
  zenvioAiStudioHandler,
} from '../controllers/contentController.ts';

const mediaStorage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOADS_DIR),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    cb(null, `zenvio_${Date.now()}_${crypto.randomUUID().slice(0, 8)}${ext}`);
  },
});

const mediaUpload = multer({
  storage: mediaStorage,
  limits: { fileSize: 50 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (
      file.mimetype.startsWith('image/') ||
      file.mimetype.startsWith('video/') ||
      file.mimetype === 'application/pdf'
    ) {
      cb(null, true);
    } else {
      cb(new Error('Only image, video, and PDF files are allowed.'));
    }
  },
});

const router = Router();

// ---------- AUTHENTICATION & PASSWORD LIFECYCLE ----------
router.get('/auth/config', getAuthConfigHandler);
router.get('/auth/me', (req: ZenvioAuthedRequest, res) => {
  req.zAuth = resolveSessionFromRequest(req) || undefined;
  getAuthSession(req, res);
});
router.post('/auth/login', zenvioRateLimit(25, 60_000), loginToPortal);
router.post('/auth/firebase-google', zenvioRateLimit(25, 60_000), firebaseGoogleLoginHandler);
router.post('/auth/logout', logoutPortal);
router.get('/integrations/firebase/public', requireZenvioAuth, requireAdminOnlyAccess, getFirebasePublicConfigHandler);
router.post('/auth/reset-request', zenvioRateLimit(15, 60_000), requestPasswordResetHandler);
router.post('/auth/reset-complete', zenvioRateLimit(15, 60_000), completePasswordResetHandler);
router.post('/auth/first-login-password', requireZenvioAuth, requireAdminOnlyAccess, completeFirstLoginPassword);
router.post('/auth/change-password', requireZenvioAuth, requireAdminOnlyAccess, requirePasswordReady, changePasswordHandler);
// Signed OAuth callback endpoint (protected via HMAC-SHA256 signed state parameter)
router.get('/oauth/:platform/callback', oauthCallbackHandler);

// Protected ZENVIO Workspace APIs (requires valid HttpOnly JWT + Admin-only authorization + first-login password cleared)
router.use(requireZenvioAuth);
router.use(requireAdminOnlyAccess);
router.use(requirePasswordReady);

// Bootstrap, Infrastructure Readiness & OAuth
router.get('/workspace/bootstrap', getWorkspaceBootstrap);
router.get('/infrastructure/status', getInfrastructureStatusHandler);
router.post('/infrastructure/mongo-migrate', requireSuperAdminClearance, mongoMigrateHandler);
router.get('/oauth/readiness', (_req, res) => res.json({ platforms: getOAuthReadinessList() }));
router.get('/analytics/:clientId', getClientAnalyticsHandler);
router.post(
  '/oauth/:platform/connect',
  forbidClientRole,
  requireZenvioPermission('editClients'),
  initiateOAuthConnectHandler
);

// Team & Account Administration
router.post('/users', forbidClientRole, requireZenvioPermission('manageTeamMembers'), createManagedUserHandler);
router.patch('/users/:id', forbidClientRole, requireZenvioPermission('manageTeamMembers'), updateMemberHandler);
router.patch(
  '/accounts/:scope/:id/status',
  forbidClientRole,
  requireZenvioPermission('manageTeamMembers'),
  changeAccountStatusHandler
);
router.post(
  '/accounts/:scope/:id/resend-setup',
  forbidClientRole,
  requireZenvioPermission('manageTeamMembers'),
  resendAccountSetupHandler
);
router.post(
  '/accounts/:scope/:id/temp-password',
  forbidClientRole,
  requireZenvioPermission('manageTeamMembers'),
  issueTempPasswordHandler
);

// Super Admin Governance
router.post('/platform/agencies', requireSuperAdminClearance, createAgencyHandler);
router.patch('/platform/agencies/:id/status', requireSuperAdminClearance, updateAgencyStatusHandler);
router.patch('/platform/agencies/:id/plan', requireSuperAdminClearance, updateAgencyPlanHandler);
router.patch('/platform/tickets/:id/reply', requireSuperAdminClearance, replySupportTicketHandler);
router.post('/support/tickets', submitSupportTicketHandler);

// Client CRM & Social Planning Accounts
router.post('/clients', forbidClientRole, saveClientHandler);
router.patch('/clients/:id/archive', forbidClientRole, requireZenvioPermission('editClients'), toggleArchiveClientHandler);
router.post('/clients/:clientId/social-accounts', forbidClientRole, requireZenvioPermission('editClients'), addSocialAccountHandler);
router.post('/clients/:clientId/social-accounts/:accountId/refresh', forbidClientRole, requireZenvioPermission('editClients'), refreshSocialAccountHandler);
router.delete('/clients/:clientId/social-accounts/:accountId', forbidClientRole, requireZenvioPermission('editClients'), removeSocialAccountHandler);

// Projects & Tasks
router.post('/projects', forbidClientRole, requireZenvioPermission('manageProjects'), createProjectHandler);
router.patch('/projects/:projectId/milestones/:milestoneId/toggle', forbidClientRole, toggleMilestoneHandler);
router.post('/tasks', forbidClientRole, createTaskHandler);
router.patch('/tasks/:id/status', forbidClientRole, updateTaskStatusHandler);
router.post('/tasks/:id/comments', forbidClientRole, addTaskCommentHandler);

// Posts, Calendar, Approvals & Scheduler
router.post('/posts', forbidClientRole, upsertPostHandler);
router.post('/posts/:id/duplicate', forbidClientRole, requireZenvioPermission('createPosts'), duplicatePostHandler);
router.patch('/posts/:id/reschedule', forbidClientRole, requireZenvioPermission('schedulePosts'), reschedulePostHandler);
router.post('/posts/:id/review', reviewPostHandler);
router.delete('/posts/:id', forbidClientRole, deletePostHandler);
router.post('/scheduler/tick', forbidClientRole, triggerSchedulerTickHandler);

// Campaigns & AI Studio
router.post('/campaigns', forbidClientRole, requireZenvioPermission('manageCampaigns'), createCampaignHandler);
router.post('/ai/generate', forbidClientRole, requireZenvioPermission('generateAIContent'), zenvioAiGenerateHandler);
router.post('/ai/studio', forbidClientRole, requireZenvioPermission('generateAIContent'), zenvioAiStudioHandler);
router.post('/ai/saved', forbidClientRole, requireZenvioPermission('generateAIContent'), saveAIOutputHandler);

// Media Library (Image, Video, PDF + Download + Rename + Delete)
router.post('/media/upload', mediaUpload.single('file'), uploadMediaHandler);
router.patch('/media/:id/rename', renameMediaHandler);
router.get('/media/:id/download', downloadMediaHandler);
router.delete('/media/:id', forbidClientRole, requireZenvioPermission('manageMedia'), deleteMediaHandler);

// Communication Hub
router.post('/threads', createThreadHandler);
router.post('/threads/:id/messages', sendThreadMessageHandler);

// Finance & Invoices
router.post('/invoices', forbidClientRole, requireZenvioPermission('manageFinance'), createInvoiceHandler);
router.post('/invoices/:id/mark-paid', forbidClientRole, requireZenvioPermission('manageFinance'), markInvoicePaidHandler);
router.post('/expenses', forbidClientRole, requireZenvioPermission('manageFinance'), addExpenseHandler);

// Notifications & Settings
router.patch('/notifications/:id/read', markNotificationReadHandler);
router.patch('/notifications/read-all', markAllNotificationsReadHandler);
router.patch('/profile', updateProfileHandler);
router.patch('/workspace-settings', forbidClientRole, updateWorkspaceSettingsHandler);

// Integrations Dashboard (MongoDB Atlas, Gemini AI, Cloudinary, Firebase Admin)
router.get('/integrations/status', getInfrastructureStatusHandler);
router.post(
  '/integrations/firebase/connect',
  forbidClientRole,
  requireZenvioPermission('manageTeamMembers'),
  connectFirebaseHandler
);
router.post(
  '/integrations/firebase/test',
  forbidClientRole,
  requireZenvioPermission('manageTeamMembers'),
  testFirebaseHandler
);
router.post(
  '/integrations/firebase/disconnect',
  forbidClientRole,
  requireZenvioPermission('manageTeamMembers'),
  disconnectFirebaseHandler
);
router.post(
  '/integrations/render/connect',
  forbidClientRole,
  requireZenvioPermission('manageTeamMembers'),
  connectRenderHandler
);
router.post(
  '/integrations/render/test',
  forbidClientRole,
  requireZenvioPermission('manageTeamMembers'),
  testRenderHandler
);
router.get(
  '/integrations/render/services/:serviceId/deploys',
  forbidClientRole,
  requireZenvioPermission('manageTeamMembers'),
  listRenderDeploysHandler
);
router.post(
  '/integrations/render/deploy',
  forbidClientRole,
  requireZenvioPermission('manageTeamMembers'),
  triggerRenderDeployHandler
);
router.post(
  '/integrations/render/disconnect',
  forbidClientRole,
  requireZenvioPermission('manageTeamMembers'),
  disconnectRenderHandler
);

router.use((_req, res) => {
  res.status(404).json({ error: 'API route not found.' });
});

export default router;
