
import mongoose from "mongoose";

import dotenv from "dotenv";
dotenv.config();


 const connectDB=async ()=>{
   try {
    
    const conn= await mongoose.connect(process.env.MONGO_URI
        , { dbName:"HealthCareDB",
            maxPoolSize:"10",
            serverSelectionTimeoutMS:"5000",
            socketTimeoutMS:"45000"
        },
        
    );
    console.log(`databse connected :${conn.connection.host}`)
   } catch (error) {
    console.log('Database connection error',error.message);
    process.exit(0);
   }
};




export { connectDB };