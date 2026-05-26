export const verifyGateway = (req, res, next) => {
  // This is a placeholder for your actual gateway authentication logic.
  // For example, you might check for a secret token passed in the headers.
  const gatewayToken = req.headers["gateway-token"];

  if (!gatewayToken || gatewayToken !== process.env.GATEWAY_SECRET) {
    return res.status(401).json({ message: "Unauthorized" });
  }

  next();
};