from pydantic import BaseModel


class AlertOut(BaseModel):
    id: str
    router_id: str | None = None
    alert_type: str
    severity: str
    title: str
    message: str
    acknowledged: bool
    created_at: str | None = None


class AlertAckRequest(BaseModel):
    alert_id: str
