-- Query 1:
WITH route_segments AS (
	SELECT route_id, (MAX(stop_order)-1) as count_segments
	FROM stops
	GROUP BY route_id
),
route_tariffs AS (
	SELECT r.route_id, r.route_number, r.route_name, r.train_type, r.base_segment_price,
			ctl.carriage_type_id, ctl.carriage_type, ctl.carriage_type_price_multiplier,
			rs.count_segments,
			COUNT(c.carriage_id) AS carriage_count,
			(r.base_segment_price * ctl.carriage_type_price_multiplier) / 100 AS segment_price,
			(r.base_segment_price * ctl.carriage_type_price_multiplier * rs.count_segments) / 100 AS full_route_price
	FROM routes r
	INNER JOIN carriages c ON c.route_id=r.route_id
	INNER JOIN carriage_type_list ctl ON ctl.carriage_type_id=c.carriage_type_id
	INNER JOIN route_segments rs ON rs.route_id=r.route_id
	WHERE r.route_status = 'ACTIVE' AND rs.count_segments>0
	GROUP BY r.route_id, r.route_number, r.route_name, r.train_type, r.base_segment_price, 
			ctl.carriage_type_id, ctl.carriage_type, ctl.carriage_type_price_multiplier, 
			rs.count_segments)

SELECT *, 
		DENSE_RANK() OVER(PARTITION BY route_id ORDER BY segment_price ASC) AS route_price_rank,
		DENSE_RANK() OVER(ORDER BY segment_price ASC) AS global_price_rank
		
FROM route_tariffs rt
ORDER BY global_price_rank ASC, route_number ASC;


-- Query 2:

WITH trip_stats AS (
		SELECT t.trip_id, r.route_number, r.route_name, t.departure_time, t.trip_status,
				COUNT(ts.ticket_id) AS total_tickets,
				COUNT(ts.ticket_id) FILTER (WHERE ts.ticket_status='PAID') AS paid_count,
				COUNT(ts.ticket_id) FILTER(WHERE ts.ticket_status='HELD') AS held_count,
				COUNT(ts.ticket_id) FILTER(WHERE ts.ticket_status='RETURNED') AS returned_count,
				COALESCE(SUM(ts.price) FILTER (WHERE ts.ticket_status='PAID'), 0) AS paid_revenue,
				COALESCE(SUM(ts.price) FILTER (WHERE ts.ticket_status='RETURNED'), 0) AS returned_ticket_value,
				COALESCE(SUM(rf.amount), 0) AS actual_refunded_amount				
		
		FROM trips t
		INNER JOIN routes r ON r.route_id=t.route_id
		LEFT JOIN ticket_segment ts ON ts.trip_id=t.trip_id
		LEFT JOIN refunds rf ON rf.ticket_id=ts.ticket_id
		GROUP BY t.trip_id, r.route_number, r.route_name,
				 t.departure_time, t.trip_status
		HAVING COUNT(ts.ticket_id) >= 2
)

SELECT *, 
		COALESCE(ROUND((returned_count * 100.0)/(
		NULLIF(paid_count+returned_count,0)), 2), 0) AS return_rate_pct
FROM trip_stats 
ORDER BY paid_revenue DESC, departure_time ASC;
