import "dotenv/config";
import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import { NestExpressApplication } from "@nestjs/platform-express";
import { join } from "path";
import { AppModule } from "./app.module";

async function bootstrap() {
  // Increase body limit for base64 delivery proof images (2 photos, client-compressed, sent as JSON).
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    bodyParser: true,
    rawBody: false,
  });
  app.useBodyParser("json", { limit: "20mb" });
  app.useBodyParser("urlencoded", { limit: "20mb", extended: true });
  app.enableCors({ origin: true, credentials: true });

  // Root uploads folder: <repo>/uploads (shared). Used for delivery proof images.
  const uploadsDir = join(__dirname, "..", "..", "..", "uploads");
  app.useStaticAssets(uploadsDir, { prefix: "/uploads/" });

  const port = Number(process.env.PORT) || 3004;
  await app.listen(port);
  console.log(`Rider backend running on http://localhost:${port}`);
}
bootstrap();
