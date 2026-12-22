

import rf_physics

class OptimizationService:
    def __init__(self, tile_manager):
        self.tile_manager = tile_manager

    def calculate_prominence(self, lat, lon, radius_km=5.0):
        """
        Calculate topographic prominence: height of peak relative to the lowest
        contour line encircling it but no higher summit.
        Simplified approximation for grid: Peak Elevation - Mean Elevation in neighborhood.
        """
        delta_deg = radius_km / 111.0
        
        # Sampling grid around point (10x10)
        steps = 10
        min_lat, max_lat = lat - delta_deg, lat + delta_deg
        min_lon, max_lon = lon - delta_deg, lon + delta_deg
        
        lat_step = (max_lat - min_lat) / steps
        lon_step = (max_lon - min_lon) / steps
        
        coords = []
        for i in range(steps + 1):
            for j in range(steps + 1):
                c_lat = min_lat + (i * lat_step)
                c_lon = min_lon + (j * lon_step)
                coords.append((c_lat, c_lon))
                
        elevs = self.tile_manager.get_elevations_batch(coords)
        
        if not elevs:
            return 0
            
        center_elevation = self.tile_manager.get_elevation(lat, lon)
        mean_elevation = sum(elevs) / len(elevs)
        
        # Prominence approximation: Peak - Mean
        prominence = center_elevation - mean_elevation
        
        return max(0, prominence)

    def check_fresnel_clearance(self, tx_lat, tx_lon, tx_h_m, rx_list, freq_mhz, k_factor=1.333, clutter_height=0.0):
        """
        Check Fresnel zone clearance to a list of existing nodes.
        Rx_list: list of dicts {lat, lon, height}
        Returns: Average clearance percentage (0.0 to 1.0+)
        """
        if not rx_list:
            return 1.0 # No nodes to block, assume clear
            
        total_clearance = 0
        count = 0
        
        for rx in rx_list:
            dist_m = rf_physics.haversine_distance(tx_lat, tx_lon, rx['lat'], rx['lon'])
            if dist_m < 100: continue # Skip too close
            
            # Get profile
            profile = self.tile_manager.get_elevation_profile(
                tx_lat, tx_lon, rx['lat'], rx['lon'], samples=20
            )
            
            # Analyze
            res = rf_physics.analyze_link(
                profile, dist_m, freq_mhz, tx_h_m, rx['height'],
                k_factor=k_factor, clutter_height=clutter_height
            )
            
            # Use min_clearance_ratio from rf_physics
            min_ratio = res.get('min_clearance_ratio', 0)
            
            if min_ratio < 0:
                clearance = 0.0 # Blocked
            else:
                # Clamp at 1.0 (100% clearance)
                clearance = min(1.0, min_ratio)
                
            total_clearance += clearance
            count += 1
            
        return total_clearance / count if count > 0 else 1.0

    def score_candidate(self, candidate, weights, rx_list=None, tx_height=10.0, rx_height=2.0, freq_mhz=915.0, k_factor=1.333, clutter_height=0.0):
        """
        candidate: {lat, lon, elevation}
        weights: {elevation, prominence, fresnel}
        rx_list: existing network nodes
        """
        # Recalculate if not present
        prominence = candidate.get('prominence')
        if prominence is None:
            prominence = self.calculate_prominence(candidate['lat'], candidate['lon'])
            
        fresnel = 1.0
        if rx_list:
            # Check fresnel against existing nodes using their heights
            # We use the passed tx_height and freq_mhz
            fresnel = self.check_fresnel_clearance(
                candidate['lat'], candidate['lon'], tx_height, rx_list, freq_mhz,
                k_factor=k_factor, clutter_height=clutter_height
            )
            
        candidate['prominence'] = prominence
        candidate['fresnel_factor'] = fresnel
        
        # Raw components only: the caller (routers/optimization.py) normalises
        # them across the batch and applies the weights.
        return {
            "elevation": candidate['elevation'],
            "prominence": prominence,
            "fresnel": fresnel
        }
