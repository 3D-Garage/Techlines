import mongoose from "mongoose";

const schema = new mongoose.Schema({
  _id: {type:mongoose.Schema.Types.ObjectId, required:true}, // Exactly one aggregate per inquiry.
  revision: {type:Number, required:true},
  status: {type:String, enum:["draft","offered","withdrawn","accepted"], required:true},
  offer: mongoose.Schema.Types.Mixed,
  draft: mongoose.Schema.Types.Mixed,
  history: {type:[mongoose.Schema.Types.Mixed], default:[]},
  grantHash: {type:String, select:false},
  grantUntil: Date,
  sessionHash: {type:String, select:false},
  sessionUntil: Date,
  acceptance: mongoose.Schema.Types.Mixed,
  shipment: mongoose.Schema.Types.Mixed,
  productionStatus: {type:String, enum:["accepted","in_production","ready","cancelled"]},
  shipmentVersion: {type:Number, default:0},
  events: {type:[mongoose.Schema.Types.Mixed], default:[]},
}, {timestamps:true});

export default mongoose.model("CustomFoxpostQuote", schema);
