# Step 1;   import data base objct
from database import init_db , Appointment, get_db
from sqlalchemy.orm import Session
from sqlalchemy import select


init_db()

# Step 3 create data contracts

import datetime as dt
from pydantic import BaseModel


class AppointmentListRequest(BaseModel):
    date: dt.date

class AppointmentRequest(BaseModel):
    patient_name: str
    reason: str
    start_time: dt.datetime

class CancelAppointment(BaseModel):
    patient_name: str
    date: dt.datetime
    reason: str | None 


class AppointmentResponse(BaseModel):
    id: int
    patient_name: str
    reason: str | None
    start_time: dt.datetime
    cancelled: bool
    created_at: dt.datetime

class CancelledAppointmentResponse(BaseModel):
    patient_name: str
    reason: str | None
    start_time: dt.datetime
    cancelled: bool = False
    created_at: dt.datetime
     

# Step:2  create a fast api enpoints

from fastapi import FastAPI, HTTPException, Depends

app = FastAPI()

#  schedule appoinment
@app.post("/schedule_appointment")
def schedule_appointment(request: AppointmentRequest, db: Session = Depends(get_db)):
    target_time = request.start_time.replace(tzinfo=None) if request.start_time.tzinfo else request.start_time
    window_start = target_time - dt.timedelta(minutes=2)
    window_end = target_time + dt.timedelta(minutes=2)

    conflict = db.execute(
        select(Appointment)
        .where(Appointment.cancelled == False)
        .where(Appointment.start_time > window_start)
        .where(Appointment.start_time < window_end)
    ).scalars().first()

    if conflict:
        raise HTTPException(
            status_code=409,
            detail="Time slot unavailable: minimum 2-minute gap required between appointments.",
        )

    new_appointment = Appointment(
        patient_name=request.patient_name,
        reason=request.reason,
        start_time=target_time
    )

    db.add(new_appointment)
    db.commit()
    db.refresh(new_appointment)

    new_appointment_response_obj = AppointmentResponse(
        id = new_appointment.id,
        patient_name = new_appointment.patient_name,
        reason = new_appointment.reason,
        start_time = new_appointment.start_time,
        cancelled = new_appointment.cancelled,
        created_at = new_appointment.created_at
    )

    return new_appointment_response_obj



#cancel appoinment

@app.post("/cancel_appointment")
def cancel_appointment(request: CancelAppointment, db: Session = Depends(get_db)):
    start_date = dt.datetime.combine(request.date, dt.time.min)
    end_date = start_date + dt.timedelta(days=1)
    result = db.execute(
        select(Appointment)
            .where(Appointment.patient_name == request.patient_name)
            .where(Appointment.start_time >= start_date)
            .where(Appointment.start_time <= end_date)
            .where(Appointment.cancelled == False)
        )

    appointments = result.scalars().all()
    if not appointments:
        raise HTTPException(status_code=404, detail="Appointment not found")

    for appointment in appointments:
        appointment.cancelled = True


    db.commit()

    return {"message":f"Appointment of {request.patient_name} at {request.date}  cancelled successfully"}



# list appoinments
@app.get("/list_appointments")
def list_appointments(request: AppointmentListRequest, db: Session = Depends(get_db)):
    start_date = dt.datetime.combine(request.date, dt.time.min)
    end_date = start_date + dt.timedelta(days=1)

    result = db.execute(
        select(Appointment).where(
            Appointment.cancelled == False,
            Appointment.start_time >= start_date,
            Appointment.start_time <= end_date,
        )
        .order_by(Appointment.start_time.asc())
    ).scalars().all()
    
    booked_appointments = []

    for appointment in result:
        appointment_obj = AppointmentResponse(
            id = appointment.id,
            patient_name = appointment.patient_name,
            reason = appointment.reason,
            start_time = appointment.start_time,
            cancelled = appointment.cancelled,
            created_at = appointment.created_at,


        )

        booked_appointments.append(appointment_obj)

    return booked_appointments

import uvicorn

if __name__ == "__main__":
    import uvicorn
    uvicorn.run("backend:app", host="127.0.0.1", port=8000,reload= True)
