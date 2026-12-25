import { Module } from "@nestjs/common";
import { MenuController } from "./menu/menu.controller";
import { OrdersController } from "./orders/orders.controller";
import { SalesController } from "./sales/sales.controller";
import { RidersController } from "./riders/riders.controller";
import { CasherAuthController } from "./auth/casher-auth.controller";

@Module({
  controllers: [MenuController, OrdersController, SalesController, RidersController, CasherAuthController],
})
export class AppModule {}
