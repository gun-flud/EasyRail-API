CREATE INDEX "idx_orders_user_id" ON "orders" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "idx_passengers_user_id" ON "passengers" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "idx_ticket_segment_order_id" ON "ticket_segment" USING btree ("order_id");--> statement-breakpoint
CREATE INDEX "idx_ticket_segment_passenger_id" ON "ticket_segment" USING btree ("passenger_id");--> statement-breakpoint
CREATE INDEX "idx_ticket_segment_trip_id" ON "ticket_segment" USING btree ("trip_id");--> statement-breakpoint
CREATE INDEX "idx_ticket_segment_carriage_id" ON "ticket_segment" USING btree ("carriage_id");--> statement-breakpoint
CREATE INDEX "idx_ticket_segment_seat_id" ON "ticket_segment" USING btree ("seat_id");--> statement-breakpoint
CREATE INDEX "idx_ticket_segment_from_stop_id" ON "ticket_segment" USING btree ("from_stop_id");--> statement-breakpoint
CREATE INDEX "idx_ticket_segment_to_stop_id" ON "ticket_segment" USING btree ("to_stop_id");--> statement-breakpoint
CREATE INDEX "idx_ticket_segment_trip_stop_orders" ON "ticket_segment" USING btree ("trip_id","from_stop_order","to_stop_order");