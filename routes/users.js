var express = require("express");
var router = express.Router();
let { validatedResult, CreateUserValidator, ModifyUserValidator } = require("../utils/validator")
let userModel = require("../schemas/users");
let userController = require("../controllers/users");
let { uploadExcel } = require("../utils/uploadHandler")
let excelJs = require("exceljs")
let roleModel = require("../schemas/roles")
let crypto = require("crypto")
let { sendAccountPassword, isMailConfigured } = require("../utils/mailHandler")
const { checkLogin,checkRole } = require("../utils/authHandler");

function getCellString(cell) {
  if (!cell) return "";
  if (typeof cell.text === "string" && cell.text.trim()) {
    return cell.text.trim();
  }

  let value = cell.value;
  if (value === undefined || value === null) {
    return "";
  }

  if (typeof value === "object") {
    if (value.text) {
      return String(value.text).trim();
    }
    if (value.richText && Array.isArray(value.richText)) {
      return value.richText.map(function (item) {
        return item.text;
      }).join("").trim();
    }
    if (value.hyperlink) {
      return String(value.text || value.hyperlink).trim();
    }
    if (value.result !== undefined && value.result !== null) {
      return String(value.result).trim();
    }
  }

  return String(value).trim();
}

function generateRandomPassword(length) {
  let chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!@#$%^&*()_+-=[]{}";
  let password = "";
  for (let i = 0; i < length; i++) {
    password += chars[crypto.randomInt(0, chars.length)];
  }
  return password;
}

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}


router.get("/", checkLogin,checkRole("ADMIN","MODERATOR"), async function (req, res, next) {
  let users = await userModel
    .find({ isDeleted: false })
  res.send(users);
});

router.get("/:id", async function (req, res, next) {
  try {
    let result = await userModel
      .find({ _id: req.params.id, isDeleted: false })
    if (result.length > 0) {
      res.send(result);
    }
    else {
      res.status(404).send({ message: "id not found" });
    }
  } catch (error) {
    res.status(404).send({ message: "id not found" });
  }
});

router.post("/", CreateUserValidator, validatedResult, async function (req, res, next) {
  try {
    let newUser = await userController.CreateAnUser(
      req.body.username, req.body.password, req.body.email,
      req.body.role, req.body.fullname, req.body.avatarUrl
    )
    res.send(newUser);
  } catch (err) {
    res.status(400).send({ message: err.message });
  }
});

router.post("/import", checkLogin, checkRole("ADMIN"), uploadExcel.single("file"), async function (req, res, next) {
  try {
    if (!req.file) {
      return res.status(400).send({ message: "vui long upload file excel" });
    }

    let workbook = new excelJs.Workbook();
    await workbook.xlsx.readFile(req.file.path);
    let worksheet = workbook.worksheets[0];

    if (!worksheet) {
      return res.status(400).send({ message: "file excel khong co du lieu" });
    }

    let roleUser = await roleModel.findOne({
      name: /user/i,
      isDeleted: false
    });

    if (!roleUser) {
      return res.status(404).send({ message: "khong tim thay role user" });
    }

    let existedUsers = await userModel
      .find({ isDeleted: false })
      .select("username email");

    let usernameSet = new Set(existedUsers.map(function (item) {
      return item.username.toLowerCase();
    }));

    let emailSet = new Set(existedUsers.map(function (item) {
      return item.email.toLowerCase();
    }));

    let headerMap = {};
    worksheet.getRow(1).eachCell(function (cell, colNumber) {
      headerMap[getCellString(cell).toLowerCase()] = colNumber;
    });

    let usernameCol = headerMap.username || 1;
    let emailCol = headerMap.email || 2;
    let startRow = (headerMap.username || headerMap.email) ? 2 : 1;
    let result = [];
    let canSendMail = isMailConfigured;

    for (let rowIndex = startRow; rowIndex <= worksheet.rowCount; rowIndex++) {
      let row = worksheet.getRow(rowIndex);
      let username = getCellString(row.getCell(usernameCol));
      let email = getCellString(row.getCell(emailCol)).toLowerCase();

      if (!username && !email) {
        continue;
      }

      let rowErrors = [];
      if (!username) {
        rowErrors.push("username khong duoc de trong");
      }
      if (!email) {
        rowErrors.push("email khong duoc de trong");
      }
      if (email && !isValidEmail(email)) {
        rowErrors.push("email sai dinh dang");
      }
      if (username && usernameSet.has(username.toLowerCase())) {
        rowErrors.push("username da ton tai");
      }
      if (email && emailSet.has(email)) {
        rowErrors.push("email da ton tai");
      }

      if (rowErrors.length > 0) {
        result.push({
          success: false,
          row: rowIndex,
          data: rowErrors
        });
        continue;
      }

      let password = generateRandomPassword(16);

      try {
        let newUser = new userModel({
          username: username,
          email: email,
          password: password,
          role: roleUser._id
        });

        await newUser.save();
        usernameSet.add(username.toLowerCase());
        emailSet.add(email);

        let mailStatus = "bo qua gui mail vi chua cau hinh SMTP";
        if (canSendMail) {
          mailStatus = "gui mail thanh cong";
          try {
            await sendAccountPassword(email, username, password);
          } catch (mailError) {
            mailStatus = "tao user thanh cong, gui mail that bai: " + mailError.message;
          }
        }

        result.push({
          success: true,
          row: rowIndex,
          data: {
            username: username,
            email: email,
            mailStatus: mailStatus
          }
        });
      } catch (error) {
        result.push({
          success: false,
          row: rowIndex,
          data: error.message
        });
      }
    }

    res.send(result);
  } catch (error) {
    res.status(400).send({ message: error.message });
  }
});

router.put("/:id", ModifyUserValidator, validatedResult, async function (req, res, next) {
  try {
    let id = req.params.id;
    let updatedItem = await userModel.findByIdAndUpdate(id, req.body, { new: true });

    if (!updatedItem) return res.status(404).send({ message: "id not found" });

    let populated = await userModel
      .findById(updatedItem._id)
    res.send(populated);
  } catch (err) {
    res.status(400).send({ message: err.message });
  }
});

router.delete("/:id", async function (req, res, next) {
  try {
    let id = req.params.id;
    let updatedItem = await userModel.findByIdAndUpdate(
      id,
      { isDeleted: true },
      { new: true }
    );
    if (!updatedItem) {
      return res.status(404).send({ message: "id not found" });
    }
    res.send(updatedItem);
  } catch (err) {
    res.status(400).send({ message: err.message });
  }
});

module.exports = router;