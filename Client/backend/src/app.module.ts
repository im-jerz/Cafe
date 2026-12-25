import { Module } from "@nestjs/common";
import { MenuController } from "./menu/menu.controller";
import { OrdersController } from "./orders/orders.controller";
import { RiderApplicationsController } from "./rider-applications/rider-applications.controller";
import { ComplaintsController } from "./complaints/complaints.controller";

@Module({
  controllers: [MenuController, OrdersController, RiderApplicationsController, ComplaintsController],
})
export class AppModule {}
