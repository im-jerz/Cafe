import "dotenv/config";
import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import { NestExpressApplication } from "@nestjs/platform-express";
import { join } from "path";
import { AppModule } from "./app.module";

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);

  app.enableCors({
    origin: (origin, callback) => {
      if (!origin || /^http:\/\/localhost:\d+$/.test(origin) || /^http:\/\/127\.0\.0\.1:\d+$/.test(origin)) {
        return callback(null, true);
      }
      return callback(new Error('Not allowed by CORS'), false);
    },
  });

  // Root uploads folder: <repo>/uploads
  const uploadsDir = join(__dirname, "..", "..", "..", "uploads");
  app.useStaticAssets(uploadsDir, { prefix: "/uploads/" });

  const port = Number(process.env.PORT) || 3001;
  await app.listen(port);
  console.log(`Admin backend running on http://localhost:${port}`);
}

bootstrap();

