import { User } from "../models/user.model.js"
import { asyncHandler } from "../utils/asynchandler.js"

export const createUsers = asyncHandler(async (req, res, next) => {
    const isUser = await User.findOne({email: req.validated.email})

    if(isUser) {
        return res.status(409).json({error: "User already exists"})
    }

    const newUser = await User.create(req.validated)
    return res.status(201).json({data: newUser})
})
export const updateUsers = asyncHandler(async(req, res, next) => {
    const { id, ...updates } = req.validated

    const updatedUser = await User.findByIdAndUpdate(id, updates, {
        returnDocument: "after",
        runValidators: true,
    })

    if(!updatedUser) {
        return res.status(404).json({error: "User does not exists"})
    }

    return res.status(200).json({data: updatedUser})
})
export const getUser = asyncHandler(async(req, res, next) => {
    const user = await User.findById(req.validated.id)

    if(!user) {
        return res.status(404).json({error: "User does not exists"})
    }

    return res.status(200).json({data: user})
})

export const getUsers = asyncHandler(async(req, res, next) => {
    const users = await User.find()

    return res.status(200).json({data: users})
})


export const deleteUsers = asyncHandler(async (req, res, next) => {
    const user = await User.findByIdAndDelete(req.validated.id)

    if(!user) {
        return res.status(404).json({
            error: "User does not exists"
        })
    }

    return res.status(204).end()
})
