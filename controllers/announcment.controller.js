import { prisma } from '../lib/prisma.js';

// Public: Get only active announcements for the storefront
export const getActiveAnnouncements = async (req, res, next) => {
    try {
        const announcements = await prisma.announcement.findMany({
            where: { isActive: true },
            orderBy: { createdAt: 'desc' }
        });

        return res.status(200).json({
            success: true,
            data: announcements
        });
    } catch (error) {
        next(error);
    }
};

// Admin: Get all announcements (both active and inactive)
export const getAllAnnouncements = async (req, res, next) => {
    try {
        const announcements = await prisma.announcement.findMany({
            orderBy: { createdAt: 'desc' }
        });

        return res.status(200).json({
            success: true,
            data: announcements
        });
    } catch (error) {
        next(error);
    }
};

// Admin: Create a new announcement
export const createAnnouncement = async (req, res, next) => {
    try {
        const { title, content, isActive } = req.body;

        const newAnnouncement = await prisma.announcement.create({
            data: {
                title,
                content,
                isActive // Defaults to true in Prisma if undefined
            }
        });

        return res.status(201).json({
            success: true,
            message: 'Announcement created successfully',
            data: newAnnouncement
        });
    } catch (error) {
        next(error);
    }
};

// Admin: Edit an existing announcement
export const updateAnnouncement = async (req, res, next) => {
    try {
        const { id } = req.params;
        const { title, content, isActive } = req.body;

        const updatedAnnouncement = await prisma.announcement.update({
            where: { id },
            data: {
                ...(title !== undefined && { title }),
                ...(content !== undefined && { content }),
                ...(isActive !== undefined && { isActive })
            }
        });

        return res.status(200).json({
            success: true,
            message: 'Announcement updated successfully',
            data: updatedAnnouncement
        });
    } catch (error) {
        if (error.code === 'P2025') {
            return res.status(404).json({
                success: false,
                message: 'Announcement not found'
            });
        }
        next(error);
    }
};

// Admin: Delete an announcement
export const deleteAnnouncement = async (req, res, next) => {
    try {
        const { id } = req.params;

        const deletedAnnouncement = await prisma.announcement.delete({
            where: { id }
        });

        return res.status(200).json({
            success: true,
            message: 'Announcement deleted successfully',
            data: deletedAnnouncement
        });
    } catch (error) {
        if (error.code === 'P2025') {
            return res.status(404).json({
                success: false,
                message: 'Announcement not found'
            });
        }
        next(error);
    }
};