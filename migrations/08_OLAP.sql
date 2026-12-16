-- Агрегація та групування

SELECT 
    ticket_status,
    COUNT(ticket_id) AS tickets_count,
    ROUND(SUM(price) / 100.0, 2) AS total_amount_uah,
    ROUND(AVG(price) / 100.0, 2) AS avg_price_uah,
    ROUND(MIN(price) / 100.0, 2) AS min_price_uah,
    ROUND(MAX(price) / 100.0, 2) AS max_price_uah
FROM ticket_segment
GROUP BY ticket_status
ORDER BY total_amount_uah DESC;


-- Join

SELECT 
    r.route_number,
    r.route_name,
    COUNT(ts.ticket_id) AS paid_tickets_count,
    ROUND(COALESCE(SUM(ts.price), 0) / 100.0, 2) AS actual_revenue_uah
FROM routes r
LEFT JOIN trips t ON t.route_id = r.route_id
LEFT JOIN ticket_segment ts 
    ON ts.trip_id = t.trip_id 
    AND ts.ticket_status = 'PAID'
GROUP BY r.route_id, r.route_number, r.route_name
ORDER BY actual_revenue_uah DESC;


-- Підзапит

SELECT 
    ts.ticket_id,
    r.route_number,
    r.route_name,
    ts.passenger_lastname || ' ' || ts.passenger_name AS passenger,
    ts.from_station_name || ' — ' || ts.to_station_name AS segment,
    ROUND(ts.price / 100.0, 2) AS ticket_price_uah,
    ROUND((
        ts.price - (
            SELECT AVG(ts_sub.price)
            FROM ticket_segment ts_sub
            INNER JOIN trips t_sub ON t_sub.trip_id = ts_sub.trip_id
            WHERE t_sub.route_id = r.route_id
        )
    ) / 100.0, 2) AS diff_from_route_avg_uah
FROM ticket_segment ts
INNER JOIN trips t ON t.trip_id = ts.trip_id
INNER JOIN routes r ON r.route_id = t.route_id
ORDER BY r.route_number, ts.price DESC;