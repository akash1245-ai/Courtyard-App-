-- Run as one transaction under the migration runner. PostgreSQL 17.
CREATE TABLE societies (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text NOT NULL,
 address text NOT NULL, timezone text NOT NULL DEFAULT 'Asia/Kolkata', version int NOT NULL DEFAULT 1
);
CREATE TABLE blocks (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), society_id uuid NOT NULL REFERENCES societies,
 name text NOT NULL, UNIQUE(society_id,name), UNIQUE(society_id,id)
);
CREATE TABLE flats (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), society_id uuid NOT NULL, block_id uuid NOT NULL,
 label text NOT NULL, UNIQUE(block_id,label), UNIQUE(society_id,id),
 FOREIGN KEY(society_id,block_id) REFERENCES blocks(society_id,id)
);
CREATE TABLE users (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), society_id uuid NOT NULL REFERENCES societies,
 name text NOT NULL, email text NOT NULL UNIQUE CHECK(email=lower(trim(email))),
 password_hash text NOT NULL, role text NOT NULL CHECK(role IN ('admin','resident','security')),
 occupancy_start timestamptz NOT NULL DEFAULT now(),
 flat_id uuid, active boolean NOT NULL DEFAULT true, version int NOT NULL DEFAULT 1,
 CHECK((role='resident')=(flat_id IS NOT NULL)), UNIQUE(society_id,id),
 FOREIGN KEY(society_id,flat_id) REFERENCES flats(society_id,id)
);
CREATE INDEX household ON users(society_id,flat_id) WHERE active;
CREATE TABLE sessions (
 token_hash bytea PRIMARY KEY, user_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
 csrf text NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), expires_at timestamptz NOT NULL
);
CREATE INDEX session_cleanup ON sessions(expires_at);
CREATE INDEX user_sessions ON sessions(user_id);
CREATE TABLE staff (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), society_id uuid NOT NULL REFERENCES societies,
 name text NOT NULL, trade text NOT NULL, active boolean NOT NULL DEFAULT true, UNIQUE(society_id,id)
);
CREATE TABLE visits (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), society_id uuid NOT NULL, flat_id uuid NOT NULL,
 created_by uuid NOT NULL, visitor_name text NOT NULL, mobile text NOT NULL CHECK(mobile ~ '^\+[1-9][0-9]{7,14}$'),
 purpose text NOT NULL, source text NOT NULL CHECK(source IN ('invite','walk_in')),
 status text NOT NULL CHECK(status IN ('pending','approved','rejected','expired','inside','exited')),
 created_at timestamptz NOT NULL DEFAULT now(), expected_at timestamptz NOT NULL,
 expires_at timestamptz NOT NULL, decided_by uuid, decided_at timestamptz,
 entered_at timestamptz, exited_at timestamptz, version int NOT NULL DEFAULT 1,
 CHECK(expires_at>expected_at), CHECK((decided_by IS NULL)=(decided_at IS NULL)),
 CHECK(status='expired' OR (status='pending')=(decided_by IS NULL)),
 CHECK((status IN ('inside','exited'))=(entered_at IS NOT NULL)),
 CHECK((status='exited')=(exited_at IS NOT NULL)), CHECK(exited_at>=entered_at),
 CHECK(entered_at>=decided_at AND entered_at<expires_at),
 FOREIGN KEY(society_id,flat_id) REFERENCES flats(society_id,id),
 FOREIGN KEY(society_id,created_by) REFERENCES users(society_id,id),
 FOREIGN KEY(society_id,decided_by) REFERENCES users(society_id,id)
);
CREATE INDEX gate ON visits(society_id,status,expected_at DESC,id);
CREATE INDEX visitor_history ON visits(society_id,flat_id,expected_at DESC,id);
CREATE INDEX expiring ON visits(expires_at) WHERE status IN ('pending','approved');
CREATE TABLE complaints (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), society_id uuid NOT NULL, author_id uuid NOT NULL, flat_id uuid NOT NULL,
 category text NOT NULL CHECK(category IN ('plumbing','electrical','security','housekeeping','maintenance')),
 description text NOT NULL, priority text NOT NULL DEFAULT 'normal' CHECK(priority IN ('low','normal','high','urgent')),
 status text NOT NULL DEFAULT 'open' CHECK(status IN ('open','assigned','in_progress','resolved','closed')),
 staff_id uuid, resolution text, version int NOT NULL DEFAULT 1, created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(), UNIQUE(society_id,id),
 CHECK((status='open')=(staff_id IS NULL)), CHECK((status IN ('resolved','closed'))=(resolution IS NOT NULL)),
 CHECK(resolution IS NULL OR length(trim(resolution))>0),
 FOREIGN KEY(society_id,author_id) REFERENCES users(society_id,id),
 FOREIGN KEY(society_id,flat_id) REFERENCES flats(society_id,id),
 FOREIGN KEY(society_id,staff_id) REFERENCES staff(society_id,id)
);
CREATE INDEX triage ON complaints(society_id,status,priority,category,created_at DESC);
CREATE INDEX my_tickets ON complaints(author_id,created_at DESC);
CREATE TABLE updates (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), society_id uuid NOT NULL, complaint_id uuid NOT NULL,
 actor_id uuid NOT NULL, kind text NOT NULL CHECK(kind IN ('created','assignment','status','comment','feedback','priority')),
 body text NOT NULL, created_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY(society_id,complaint_id) REFERENCES complaints(society_id,id),
 FOREIGN KEY(society_id,actor_id) REFERENCES users(society_id,id)
);
CREATE INDEX timeline ON updates(complaint_id,created_at,id);
CREATE TABLE notices (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), society_id uuid NOT NULL, author_id uuid NOT NULL,
 title text NOT NULL, body text NOT NULL, category text NOT NULL CHECK(category IN ('general','maintenance','events','emergency')),
 audience text NOT NULL CHECK(audience IN ('all','blocks')), version int NOT NULL DEFAULT 1,
 created_at timestamptz NOT NULL DEFAULT now(), published_at timestamptz, UNIQUE(society_id,id),
 FOREIGN KEY(society_id,author_id) REFERENCES users(society_id,id)
);
CREATE INDEX feed ON notices(society_id,published_at DESC,id);
CREATE TABLE targets (
 society_id uuid NOT NULL, notice_id uuid NOT NULL, block_id uuid NOT NULL, PRIMARY KEY(notice_id,block_id),
 FOREIGN KEY(society_id,notice_id) REFERENCES notices(society_id,id),
 FOREIGN KEY(society_id,block_id) REFERENCES blocks(society_id,id)
);
CREATE TABLE receipts (
 society_id uuid NOT NULL, notice_id uuid NOT NULL, user_id uuid NOT NULL, version int NOT NULL,
 read_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(notice_id,user_id,version),
 FOREIGN KEY(society_id,notice_id) REFERENCES notices(society_id,id),
 FOREIGN KEY(society_id,user_id) REFERENCES users(society_id,id)
);
CREATE TABLE files (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), society_id uuid NOT NULL, complaint_id uuid UNIQUE, notice_id uuid,
 filename text NOT NULL, mime text NOT NULL CHECK(mime IN ('image/jpeg','image/png','application/pdf')),
 content bytea NOT NULL CHECK(octet_length(content) BETWEEN 1 AND 5242880),
 CHECK(num_nonnulls(complaint_id,notice_id)=1), CHECK(complaint_id IS NULL OR mime<>'application/pdf'),
 FOREIGN KEY(society_id,complaint_id) REFERENCES complaints(society_id,id),
 FOREIGN KEY(society_id,notice_id) REFERENCES notices(society_id,id)
);
CREATE INDEX attachments ON files(notice_id);
CREATE TABLE audit (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, society_id uuid NOT NULL, actor_id uuid NOT NULL,
 entity text NOT NULL, entity_id uuid NOT NULL, action text NOT NULL, request_id uuid NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY(society_id,actor_id) REFERENCES users(society_id,id)
);
CREATE INDEX audit_entity ON audit(society_id,entity,entity_id,created_at);
CREATE TABLE retries (
 user_id uuid NOT NULL REFERENCES users, key uuid NOT NULL, fingerprint bytea NOT NULL,
 resource_id uuid NOT NULL, expires_at timestamptz NOT NULL, PRIMARY KEY(user_id,key)
);
