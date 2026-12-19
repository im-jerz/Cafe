import { Module } from "@nestjs/common";
import { MenuController } from "./menu/menu.controller";
import { OrdersController } from "./orders/orders.controller";

@Module({
  controllers: [MenuController, OrdersController],
})
export class AppModule {}
