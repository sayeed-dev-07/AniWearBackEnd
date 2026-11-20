import { v2 as cloudinary } from 'cloudinary';

// Automatically reads process.env.CLOUDINARY_URL
cloudinary.config({
    secure: true
});

export const uploadToCloudinary = (fileBuffer, folder = 'ecommerce/products') => {
    return new Promise((resolve, reject) => {
        const stream = cloudinary.uploader.upload_stream(
            { folder, resource_type: 'image' },
            (error, result) => {
                if (error) return reject(error);
                resolve(result.secure_url);
            }
        );
        stream.end(fileBuffer);
    });
};

const getPublicIdFromUrl = (url) => {
    const parts = url.split('/upload/');
    if (parts.length < 2) return null;
    // Strips version prefix (v123456/) and file extension (.jpg, .webp, etc.)
    return parts[1].replace(/^v\d+\//, '').replace(/\.[^/.]+$/, '');
};

export const deleteFromCloudinary = async (urls = []) => {
    const publicIds = urls.map(getPublicIdFromUrl).filter(Boolean);
    if (publicIds.length === 0) return;

    await Promise.allSettled(
        publicIds.map((publicId) => cloudinary.uploader.destroy(publicId))
    );
};