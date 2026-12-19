import { Module } from "@nestjs/common";
import { MenuController } from "./menu/menu.controller";
import { OrdersController } from "./orders/orders.controller";
import { SalesController } from "./sales/sales.controller";

@Module({
  controllers: [MenuController, OrdersController, SalesController],
})
export class AppModule {}
