from pydantic import BaseModel, field_validator
from typing import Optional

class NodeConfig(BaseModel):
    id: str
    lat: float
    lon: float
    height: float = 10.0
    name: Optional[str] = None
    radius: float = 5000.0  # Max coverage radius in meters

    @field_validator('lat')
    @classmethod
    def validate_lat(cls, v):
        if not -90 <= v <= 90:
            raise ValueError('Latitude must be between -90 and 90')
        return v

    @field_validator('lon')
    @classmethod
    def validate_lon(cls, v):
        if not -180 <= v <= 180:
            raise ValueError('Longitude must be between -180 and 180')
        return v
