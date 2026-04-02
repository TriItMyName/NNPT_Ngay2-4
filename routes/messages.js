var express = require('express')
var router = express.Router()
let mongoose = require('mongoose')
let messageModel = require('../schemas/messages')
const { checkLogin } = require('../utils/authHandler')

router.get('/', checkLogin, async function (req, res, next) {
    try {
        let currentUserId = new mongoose.Types.ObjectId(req.user._id)
        let result = await messageModel.aggregate([
            {
                $match: {
                    $or: [
                        { from: currentUserId },
                        { to: currentUserId }
                    ]
                }
            },
            {
                $addFields: {
                    partner: {
                        $cond: [
                            { $eq: ['$from', currentUserId] },
                            '$to',
                            '$from'
                        ]
                    }
                }
            },
            {
                $sort: {
                    createdAt: -1
                }
            },
            {
                $group: {
                    _id: '$partner',
                    message: { $first: '$$ROOT' }
                }
            },
            {
                $replaceRoot: {
                    newRoot: '$message'
                }
            },
            {
                $sort: {
                    createdAt: -1
                }
            }
        ])

        await messageModel.populate(result, [
            { path: 'from', select: 'username fullName avatarUrl' },
            { path: 'to', select: 'username fullName avatarUrl' }
        ])

        res.send(result)
    } catch (error) {
        res.status(400).send({ message: error.message })
    }
})

router.get('/:userID', checkLogin, async function (req, res, next) {
    try {
        let currentUserId = req.user._id
        let userID = req.params.userID

        if (!mongoose.Types.ObjectId.isValid(userID)) {
            return res.status(400).send({ message: 'userID khong hop le' })
        }

        let result = await messageModel
            .find({
                $or: [
                    { from: currentUserId, to: userID },
                    { from: userID, to: currentUserId }
                ]
            })
            .sort({ createdAt: 1 })
            .populate('from', 'username fullName avatarUrl')
            .populate('to', 'username fullName avatarUrl')

        res.send(result)
    } catch (error) {
        res.status(400).send({ message: error.message })
    }
})

router.post('/', checkLogin, async function (req, res, next) {
    try {
        let currentUserId = req.user._id
        let { to, messageContent } = req.body

        if (!to || !mongoose.Types.ObjectId.isValid(to)) {
            return res.status(400).send({ message: 'to phai la userID hop le' })
        }

        if (
            !messageContent ||
            !['file', 'text'].includes(messageContent.type) ||
            !messageContent.text
        ) {
            return res.status(400).send({
                message: 'messageContent khong hop le (type: file/text, text: noi dung hoac duong dan file)'
            })
        }

        let newMessage = new messageModel({
            from: currentUserId,
            to: to,
            messageContent: {
                type: messageContent.type,
                text: messageContent.text
            }
        })

        await newMessage.save()
        await newMessage.populate('from', 'username fullName avatarUrl')
        await newMessage.populate('to', 'username fullName avatarUrl')

        res.send(newMessage)
    } catch (error) {
        res.status(400).send({ message: error.message })
    }
})

module.exports = router