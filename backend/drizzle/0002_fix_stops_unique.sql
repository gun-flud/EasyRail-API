ALTER TABLE "stops" DROP CONSTRAINT "uq_stops_route_order";--> statement-breakpoint
ALTER TABLE "stops" ADD CONSTRAINT "uq_stops_route_order" UNIQUE("route_id","stop_order");