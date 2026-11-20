import { Router } from 'express';
import { verifyAdmin, verifyAuth } from '../middlewares/auth.js';
import { validateRequest } from '../middlewares/validations.js';
import { announcementIdParamsSchema, createAnnouncementSchema, updateAnnouncementSchema } from '../validators/schema.js';
import { createAnnouncement, deleteAnnouncement, getActiveAnnouncements, getAllAnnouncements, updateAnnouncement } from '../controllers/announcment.controller.js';


export const AnnouncementRoutes = Router();

// Public storefront route
AnnouncementRoutes.get('/', getActiveAnnouncements);

// Admin routes
AnnouncementRoutes.get('/all', verifyAuth, verifyAdmin, getAllAnnouncements);
AnnouncementRoutes.post(
    '/',
    verifyAuth,
    verifyAdmin,
    validateRequest(createAnnouncementSchema),
    createAnnouncement
);
AnnouncementRoutes.patch(
    '/:id',
    verifyAuth,
    verifyAdmin,
    validateRequest(announcementIdParamsSchema),
    validateRequest(updateAnnouncementSchema),
    updateAnnouncement
);
AnnouncementRoutes.delete(
    '/:id',
    verifyAuth,
    verifyAdmin,
    validateRequest(announcementIdParamsSchema),
    deleteAnnouncement
);