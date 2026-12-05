"""Digital prescription request models."""
from datetime import date
from typing import List, Literal, Optional

from pydantic import BaseModel, Field, model_validator

__all__ = ["RxTemplate", "RxMedicine", "RxVitals", "RxCreate", "RxShare", "RxCancel", "RxSavedMedicines", "RxSignature", "RxStop"]


class RxTemplate(BaseModel):
    """The prescription format a doctor sets once; copied into every prescription issued."""
    clinic_name: str = Field("", max_length=120)
    clinic_address: str = Field("", max_length=300)
    clinic_phone: str = Field("", max_length=30)
    qualification: str = Field("", max_length=120)
    registration_number: str = Field("", max_length=60)
    header_note: str = Field("", max_length=200)
    footer_note: str = Field("", max_length=300)
    accent_color: str = Field("#0D9488", pattern=r"^#[0-9A-Fa-f]{6}$")
    paper_size: Literal["A4", "A5"] = "A4"
    show_vitals: bool = True


class RxMedicine(BaseModel):
    name: str = Field(..., min_length=1, max_length=120)
    dosage: str = Field("", max_length=60)
    morning: bool = False
    afternoon: bool = False
    night: bool = False
    sos: bool = False
    duration_days: int = Field(5, ge=1, le=365)
    instructions: str = Field("", max_length=200)

    @model_validator(mode="after")
    def _needs_a_time(self):
        if not (self.morning or self.afternoon or self.night or self.sos):
            raise ValueError("Choose morning, afternoon, night or SOS for every medicine.")
        return self


class RxVitals(BaseModel):
    blood_pressure: str = Field("", max_length=20)
    pulse: str = Field("", max_length=20)
    temperature: str = Field("", max_length=20)
    weight: str = Field("", max_length=20)
    spo2: str = Field("", max_length=20)


class RxCreate(BaseModel):
    patient_id: str = Field(..., min_length=1, max_length=40)
    diagnosis: str = Field(..., min_length=1, max_length=500)
    complaints: str = Field("", max_length=1000)
    allergies: str = Field("", max_length=300)
    vitals: RxVitals = Field(default_factory=RxVitals)
    medicines: List[RxMedicine] = Field(..., min_length=1, max_length=30)
    tests: str = Field("", max_length=1000)
    advice: str = Field("", max_length=2000)
    follow_up_date: Optional[date] = None


class RxSavedMedicines(BaseModel):
    medicines: List[RxMedicine] = Field(default_factory=list, max_length=100)


class RxSignature(BaseModel):
    image: str = Field(..., max_length=3_000_000)  # data:image/...;base64,


class RxStop(BaseModel):
    reason: str = Field(..., min_length=3, max_length=300)


class RxShare(BaseModel):
    note: str = Field("", max_length=300)
    doctor_id: Optional[str] = Field(None, max_length=40)


class RxCancel(BaseModel):
    reason: str = Field(..., min_length=3, max_length=300)
