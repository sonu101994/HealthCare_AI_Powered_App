
import dotenv from 'dotenv';
dotenv.config();
import {connectDB} from './config/connectDB.js';
import app from './app.js';


connectDB();
const PORT=process.env.PORT||5000;

export const server=app.listen(PORT,
    ()=>{
        console.log(`server running successfully on port ${PORT}`);
    }
);


