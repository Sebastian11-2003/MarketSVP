
function authorizeRole(...roles) {
    return (req, res, next) => {
        if (!req.session.user) {
            return res.status(401).json({
                success: false,
                message: 'Silakan login terlebih dahulu'
            });
        }

        if (!roles.includes(req.session.user.role)) {
            return res.status(403).json({
                success: false,
                message: 'Kamu tidak memiliki akses'
            });
        }

        next();
    };
}

module.exports = { authorizeRole };
