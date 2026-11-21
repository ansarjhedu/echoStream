import mongoose from "mongoose";
const schema=mongoose.Schema;

const tokenSchema=new schema({
    user:{
        type:mongoose.Schema.Types.ObjectId,
        ref:"User",
        required:true,
    },
    refreshToken:{
        type:String,
        required:true,
    },
    expiresAt:{
        type:Date,
        required:true,
    },
    /** Previous refresh tokens stay valid briefly so an aborted response can retry. */
    replacedBy:{
        type:String,
        default:null,
    },
    graceUntil:{
        type:Date,
        default:null,
    },
    successorAccessToken:{
        type:String,
        default:null,
    },
},{timestamps:true});

const Token=mongoose.model("Token",tokenSchema);
export default Token;