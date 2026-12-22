from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from config import settings
from routers import components, design, health, layout, package_model, research

app = FastAPI(
    title="Jarvis Silicon API",
    description="AI-powered semiconductor chip design platform",
    version="0.1.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins.split(","),
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(health.router)
app.include_router(design.router, prefix="/api/v1")
app.include_router(research.router, prefix="/api/v1")
app.include_router(layout.router, prefix="/api/v1")
app.include_router(components.router, prefix="/api/v1")
app.include_router(package_model.router, prefix="/api/v1")

from routers import brief, device
app.include_router(brief.router, prefix="/api/v1")

app.include_router(device.router, prefix="/api/v1")

from routers import reconstruction
app.include_router(reconstruction.router, prefix="/api/v1")
