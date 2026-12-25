import { Module } from "@nestjs/common";
import { UploadsController } from "./uploads/uploads.controller";
import { MenuController } from "./menu/menu.controller";
import { SalesController } from "./sales/sales.controller";
import { OrdersController } from "./orders/orders.controller";
import { InventoryController } from "./inventory/inventory.controller";
import { RiderApplicationsController } from "./rider-applications/rider-applications.controller";
import { CasherAccountController } from "./casher-account/casher-account.controller";
import { ComplaintsController } from "./complaints/complaints.controller";

@Module({
  controllers: [UploadsController, MenuController, SalesController, OrdersController, InventoryController, RiderApplicationsController, CasherAccountController, ComplaintsController],
})
export class AppModule {}
