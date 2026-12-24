import express from "express";
import helmet from "helmet";
import cors from "cors";
import cookieParser from "cookie-parser";
import compression from "compression";
import morgan from "morgan";
import{rateLimit} from "express-rate-limit";
import createError from "http-errors";
import dotenv from "dotenv";
dotenv.config();

const app = express();

// set security HTTP headers
app.use(helmet());

// enable cors

const corsOptions = {
    origin: [process.env.FORONTEND_URL || "http://localhost:3000"],
    methods: ["GET", "POST", "PATCH", "PUT", "DELETE"],
    Credentials: true,
    optionsSuccessStatus: 200,
};

app.use(
    cors(
        corsOptions
    )
);

// body parser 
app.use(express.json({ limit: "10kb" }));
app.use(express.urlencoded({ extended: true, limit: "10kb" }));

// cookie parser
app.use(cookieParser(process.env.COOKIE_SECRET));


// compression
// app.use(compression);

// Logging
if (process.env.NODE_ENV === 'development') {
    app.use(morgan('dev'));
}



// rate limiting

const limiter = rateLimit(
    {
        windowMs: process.env.RATE_LIMIT_WINDOW_MS || 15 * 60 * 1000, //15 minutes
        max: process.env.RATE_LIMIT_MAX || 100, // Limit each IP to 100 requests per windowMs
        message:{
            status:'error',
            message:"Too many requests from this IP, please try agsin later"
        },
    },
);




app.use(limiter);


// health check endpoint
app.get("/api/health",(req,res)=>{
    res.status(200).json(
        {
            status:"success",
            message:"healthcare api is running"
        }
    )
});






export default app;
