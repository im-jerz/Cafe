import {
  BadRequestException,
  Controller,
  Post,
  UploadedFile,
  UseInterceptors,
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import { diskStorage } from "multer";
import { existsSync, mkdirSync } from "fs";
import { extname, join } from "path";

const uploadsDir = join(__dirname, "..", "..", "..", "..", "uploads");

function ensureUploadsDir() {
  if (!existsSync(uploadsDir)) mkdirSync(uploadsDir, { recursive: true });
}

const allowed = new Set(["image/jpeg", "image/png", "image/webp"]);
const maxSize = 2 * 1024 * 1024; // 2MB

@Controller("api/uploads")
export class UploadsController {
  @Post("menu-image")
  @UseInterceptors(
    FileInterceptor("file", {
      storage: diskStorage({
        destination: (_req, _file, cb) => {
          ensureUploadsDir();
          cb(null, uploadsDir);
        },
        filename: (_req, file, cb) => {
          const safeExt = (extname(file.originalname) || ".jpg").toLowerCase();
          const name = `menu-${Date.now()}-${Math.round(Math.random() * 1e9)}${safeExt}`;
          cb(null, name);
        },
      }),
      limits: { fileSize: maxSize },
      fileFilter: (_req, file, cb) => {
        if (!allowed.has(file.mimetype)) {
          return cb(new BadRequestException("Only JPG, PNG, or WEBP images are allowed."), false);
        }
        cb(null, true);
      },
    }),
  )
  uploadMenuImage(@UploadedFile() file?: Express.Multer.File) {
    if (!file) {
      throw new BadRequestException("Image file is required.");
    }
    if (!allowed.has(file.mimetype)) {
      throw new BadRequestException("Only JPG, PNG, or WEBP images are allowed.");
    }
    if (file.size > maxSize) {
      throw new BadRequestException("Image is too large. Maximum size is 2MB.");
    }

    return {
      ok: true,
      filename: file.filename,
      url: `/uploads/${file.filename}`,
    };
  }
}
