import { Module } from "@nestjs/common";
import { UploadsController } from "./uploads/uploads.controller";
import { MenuController } from "./menu/menu.controller";
import { SalesController } from "./sales/sales.controller";
import { OrdersController } from "./orders/orders.controller";
import { InventoryController } from "./inventory/inventory.controller";

@Module({
  controllers: [UploadsController, MenuController, SalesController, OrdersController, InventoryController],
})
export class AppModule {}
