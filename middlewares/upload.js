import multer from 'multer';

const ALLOWED_MIME_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];

const upload = multer({
    storage: multer.memoryStorage(),
    fileFilter: (req, file, cb) => {
        if (ALLOWED_MIME_TYPES.includes(file.mimetype)) {
            cb(null, true);
        } else {
            cb(new Error('Invalid file type. Only JPG, JPEG, PNG, and WebP images are allowed.'), false);
        }
    },
    limits: {
        fileSize: 5 * 1024 * 1024, // 5MB per image
        files: 6                   // Max 6 files per request
    }
});

// 1. Parse multipart/form-data and return clean 400 errors for Multer issues
export const parseProductImages = (req, res, next) => {
    upload.array('images', 6)(req, res, (error) => {
        if (!error) return next();

        const message = error instanceof multer.MulterError
            ? error.code === 'LIMIT_FILE_SIZE'
                ? 'Each image must be 5MB or smaller.'
                : error.code === 'LIMIT_FILE_COUNT' || error.code === 'LIMIT_UNEXPECTED_FILE'
                    ? 'You can upload at most 6 images (using the "images" field).'
                    : error.message
            : error.message;

        return res.status(400).json({ success: false, message });
    });
};

// 2. Verify actual file bytes (prevents spoofed file extensions/MIME types)
const isRealImageBuffer = (buffer) => {
    if (!buffer || buffer.length < 12) return false;

    const isJpeg = buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
    const isPng = buffer.subarray(0, 8).equals(
        Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
    );
    const isWebp = buffer.subarray(0, 4).toString('ascii') === 'RIFF'
        && buffer.subarray(8, 12).toString('ascii') === 'WEBP';

    return isJpeg || isPng || isWebp;
};

export const validateProductImageBuffers = (req, res, next) => {
    const invalidFile = (req.files || []).find((file) => !isRealImageBuffer(file.buffer));
    if (invalidFile) {
        return res.status(400).json({
            success: false,
            message: 'Invalid image file. Please upload a genuine JPG, PNG, or WebP image.'
        });
    }
    next();
};