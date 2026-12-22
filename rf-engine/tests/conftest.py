import os
import sys

# Tests import rf-engine modules (dem, tile_manager, server, ...) by name.
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
