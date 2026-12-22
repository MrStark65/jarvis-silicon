from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    database_url: str = "postgresql+asyncpg://jarvis:jarvis@localhost:5432/jarvis_silicon"
    redis_url: str = "redis://localhost:6379"
    neo4j_uri: str = "bolt://localhost:7687"
    neo4j_user: str = "neo4j"
    neo4j_password: str = "jarvis123"
    openai_api_key: str = ""
    anthropic_api_key: str = ""
    google_api_key: str = ""
    google_project_id: str = ""
    gemini_model: str = "gemini-flash-latest"
    debug: bool = True
    cors_origins: str = "http://localhost:3000"

    class Config:
        env_file = ".env"


settings = Settings()
