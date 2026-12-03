import nodemailer from "nodemailer";

/**
 * Creates a configured Nodemailer transporter.
 * Falls back to console output if SMTP credentials are not configured.
 */
function getTransporter() {
  const host = process.env.SMTP_HOST || "smtp-relay.brevo.com";
  const port = parseInt(process.env.SMTP_PORT || "587", 10);
  const user = process.env.SMTP_USER || process.env.BREVO_USER || "moualerp@gmail.com";
  const pass = process.env.SMTP_PASS || process.env.BREVO_API_KEY;

  if (!pass) {
    return null;
  }

  return nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth: { user, pass },
  });
}

/**
 * Sends a welcome email with credentials and trial details to new demo users.
 */
export async function sendDemoWelcomeEmail(params: {
  toEmail: string;
  recipientName: string;
  shopName: string;
  password?: string;
  trialExpiresAt: Date;
  loginUrl?: string;
}) {
  const { toEmail, recipientName, shopName, password, trialExpiresAt } = params;
  const rawBaseUrl = params.loginUrl || process.env.NEXTAUTH_URL || "https://jewelry-store-management-three.vercel.app";
  const loginUrl = rawBaseUrl.endsWith("/login")
    ? rawBaseUrl
    : `${rawBaseUrl.replace(/\/$/, "")}/login`;
  const expiryDateFormatted = trialExpiresAt.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });

  const subject = `Welcome to Your Jewelry ERP Demo - ${shopName}`;
  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: auto; padding: 20px; border: 1px solid #e2e8f0; border-radius: 8px;">
      <h2 style="color: #b45309; text-align: center;">Welcome to Jewelry Store Management ERP</h2>
      <p>Dear <strong>${recipientName}</strong>,</p>
      <p>Thank you for booking a trial for <strong>${shopName}</strong>! Your 14-day interactive demo environment has been activated with realistic gold and diamond inventory.</p>
      
      <div style="background-color: #fef3c7; border-left: 4px solid #d97706; padding: 12px; margin: 20px 0;">
        <h4 style="margin: 0 0 8px 0; color: #92400e;">Demo Access Details:</h4>
        <p style="margin: 4px 0;"><strong>Store URL:</strong> <a href="${loginUrl}">${loginUrl}</a></p>
        <p style="margin: 4px 0;"><strong>Admin Email:</strong> ${toEmail}</p>
        ${password ? `<p style="margin: 4px 0;"><strong>Temporary Password:</strong> <code style="background: #fff; padding: 2px 6px; border-radius: 4px;">${password}</code></p>` : ""}
        <p style="margin: 4px 0;"><strong>Trial Valid Until:</strong> ${expiryDateFormatted} (14 Days)</p>
      </div>

      <p><strong>What is pre-loaded in your demo?</strong></p>
      <ul>
        <li>22K Hallmarked Gold Ornaments & 18K Diamond Rings</li>
        <li>RFID Tags with automated mock scanning</li>
        <li>Real-time Gold & Silver rate calculators</li>
        <li>Sample billing invoices & customer ledger</li>
      </ul>

      <p style="text-align: center; margin: 30px 0;">
        <a href="${loginUrl}" style="background-color: #b45309; color: #ffffff; padding: 12px 24px; text-decoration: none; border-radius: 6px; font-weight: bold;">Login to Your Demo</a>
      </p>

      <p style="color: #64748b; font-size: 13px; text-align: center;">
        Need assistance or ready to unlock the full edition? Contact our team at <a href="mailto:moualerp@gmail.com">moualerp@gmail.com</a>.
      </p>
    </div>
  `;

  const transporter = getTransporter();
  if (!transporter) {
    console.log(`[Email Service - Mock Log] Demo email for ${toEmail}:`, { subject, loginUrl, expiryDateFormatted });
    return { success: true, mocked: true };
  }

  try {
    await transporter.sendMail({
      from: '"Jewelry ERP" <moualerp@gmail.com>',
      to: toEmail,
      subject,
      html,
    });
    return { success: true, mocked: false };
  } catch (error) {
    console.error("Failed to send demo welcome email:", error);
    return { success: false, error };
  }
}

/**
 * Sends a confirmation email with production credentials and license key when upgrading to paid.
 */
export async function sendLicenseUnlockedEmail(params: {
  toEmail: string;
  recipientName: string;
  shopName: string;
  licenseKey: string;
  tier: string;
  licensedUntil?: Date | null;
}) {
  const { toEmail, recipientName, shopName, licenseKey, tier, licensedUntil } = params;
  const rawBaseUrl = process.env.NEXTAUTH_URL || "https://jewelry-store-management-three.vercel.app";
  const loginUrl = rawBaseUrl.endsWith("/login")
    ? rawBaseUrl
    : `${rawBaseUrl.replace(/\/$/, "")}/login`;
  const validUntilFormatted = licensedUntil
    ? licensedUntil.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })
    : "Lifetime / Perpetual";

  const subject = `🎉 Software License Unlocked - ${shopName} [${tier}]`;
  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: auto; padding: 20px; border: 1px solid #e2e8f0; border-radius: 8px;">
      <h2 style="color: #047857; text-align: center;">Your Jewelry ERP License is Active!</h2>
      <p>Dear <strong>${recipientName}</strong>,</p>
      <p>Congratulations! Your software subscription for <strong>${shopName}</strong> has been successfully upgraded to the <strong>${tier}</strong> plan.</p>
      
      <div style="background-color: #ecfdf5; border-left: 4px solid #10b981; padding: 12px; margin: 20px 0;">
        <h4 style="margin: 0 0 8px 0; color: #065f46;">Your License Details:</h4>
        <p style="margin: 4px 0;"><strong>License Key:</strong> <code style="background: #fff; padding: 4px 8px; border: 1px solid #a7f3d0; border-radius: 4px; font-weight: bold; font-size: 14px;">${licenseKey}</code></p>
        <p style="margin: 4px 0;"><strong>Plan Tier:</strong> ${tier}</p>
        <p style="margin: 4px 0;"><strong>Status:</strong> Active (Full Version)</p>
        <p style="margin: 4px 0;"><strong>Valid Until:</strong> ${validUntilFormatted}</p>
      </div>

      <p><strong>All limits have been lifted:</strong></p>
      <ul>
        <li>Unlimited daily invoice billing</li>
        <li>Full GST report & Excel data export unlocked</li>
        <li>Multi-branch sync enabled</li>
        <li>Unlimited RFID scanning & inventory ledgers</li>
      </ul>

      <p style="text-align: center; margin: 30px 0;">
        <a href="${loginUrl}" style="background-color: #047857; color: #ffffff; padding: 12px 24px; text-decoration: none; border-radius: 6px; font-weight: bold;">Launch Production ERP</a>
      </p>

      <p style="color: #64748b; font-size: 13px; text-align: center;">
        Official Support: <a href="mailto:moualerp@gmail.com">moualerp@gmail.com</a>
      </p>
    </div>
  `;

  const transporter = getTransporter();
  if (!transporter) {
    console.log(`[Email Service - Mock Log] License email for ${toEmail}:`, { subject, licenseKey, tier });
    return { success: true, mocked: true };
  }

  try {
    await transporter.sendMail({
      from: '"Jewelry ERP License Dept" <moualerp@gmail.com>',
      to: toEmail,
      subject,
      html,
    });
    return { success: true, mocked: false };
  } catch (error) {
    console.error("Failed to send license email:", error);
    return { success: false, error };
  }
}
