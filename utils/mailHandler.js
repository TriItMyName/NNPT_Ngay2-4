const nodemailer = require("nodemailer");

const smtpUser = process.env.MAILTRAP_USER || "";
const smtpPass = process.env.MAILTRAP_PASS || "";
const smtpHost = process.env.MAILTRAP_HOST || "sandbox.smtp.mailtrap.io";
const smtpPort = Number(process.env.MAILTRAP_PORT || 25);
const isMailConfigured = Boolean(smtpUser && smtpPass);

const transporter = nodemailer.createTransport({
    host: smtpHost,
    port: smtpPort,
    secure: false, // Use true for port 465, false for port 587
    auth: {
        user: smtpUser,
        pass: smtpPass,
    },
    connectionTimeout: 5000,
    greetingTimeout: 5000,
    socketTimeout: 5000
});

function ensureMailConfig() {
    if (!isMailConfigured) {
        throw new Error("chua cau hinh SMTP (MAILTRAP_USER/MAILTRAP_PASS)");
    }
}

module.exports = {
    isMailConfigured: isMailConfigured,
    sendMail: async function (to,url) {
        ensureMailConfig();
        const info = await transporter.sendMail({
            from: 'hehehe@gmail.com',
            to: to,
            subject: "reset password URL",
            text: "click vao day de doi pass", // Plain-text version of the message
            html: "click vao <a href="+url+">day</a> de doi pass", // HTML version of the message
        });

        console.log("Message sent:", info.messageId);
    },
    sendAccountPassword: async function (to, username, password) {
        ensureMailConfig();
        const info = await transporter.sendMail({
            from: 'hehehe@gmail.com',
            to: to,
            subject: "thong tin tai khoan",
            text: "tai khoan cua ban\nusername: " + username + "\npassword: " + password,
            html: "<p>tai khoan cua ban</p><p><b>username:</b> " + username + "</p><p><b>password:</b> " + password + "</p>"
        });

        console.log("Message sent:", info.messageId);
    }
}
