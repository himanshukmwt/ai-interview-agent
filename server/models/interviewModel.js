import mongoose from 'mongoose';

const questionSchema = new mongoose.Schema({
    question: {
        type: String,
        required: true,
    },

    difficulty: {
        type: String,
        enum: ["easy", "medium", "hard"],

    },

    timeLimit: {
        type: Number, 
    },

    answer: {
        type: String,
        default: "",
    },

    feedback: {
        type: String,
        default: "",
    },

    score: {
        type: Number,
        default: 0,
    },

    confidence: {
        type: Number,
        default: 0,
    },

    communication: {
        type: Number,
        default: 0,
    },

    correctness: {
        type: Number,
        default: 0,
    },
    
    isFollowUp: {
        type: Boolean,
        default: false,
    },

    parentQuestion:{
        type:Number 
    }
});

const interviewSchema=new mongoose.Schema({
    userId:{
        type:mongoose.Schema.Types.ObjectId,
        ref:"User",
        required:true,
    },
    role:{
        type:String,
        required:true,
    },
    experience:{
        type:String,
        required:true,
    },
    mode:{
        type:String,
        enum:["HR", "Technical"],
        required:true,
    },
    resumeText:{
        type:String,
    },
    questions:[questionSchema],

    finalScore:{
        type:Number,
        default:0,
    },
    status:{
        type:String,
        enum:["Incompleted", "Completed"],
        default:"Incompleted",
    },
    
},{timestamps:true});

interviewSchema.index({ userId: 1, createdAt: -1 });
interviewSchema.index({ userId: 1, status: 1 });

const Interview=mongoose.model("Interview",interviewSchema);

export default Interview;