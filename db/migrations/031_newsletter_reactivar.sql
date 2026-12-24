-- El administrador puede volver a dar de alta a quien se dio de baja. La baja y su motivo se conservan; aquí queda cuándo se deshizo.
ALTER TABLE newsletter_bajas ADD COLUMN IF NOT EXISTS reactivated_at timestamptz;
