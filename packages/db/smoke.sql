BEGIN;
DO $$
DECLARE a uuid; b uuid; k uuid; f uuid; u uuid; v uuid;
BEGIN
 INSERT INTO societies(name,address) VALUES('A','Test') RETURNING id INTO a;
 INSERT INTO societies(name,address) VALUES('B','Test') RETURNING id INTO b;
 INSERT INTO blocks(society_id,name) VALUES(a,'East') RETURNING id INTO k;
 INSERT INTO flats(society_id,block_id,label) VALUES(a,k,'101') RETURNING id INTO f;
 BEGIN
  INSERT INTO flats(society_id,block_id,label) VALUES(b,k,'201');
  RAISE EXCEPTION 'cross tenant block accepted';
 EXCEPTION WHEN foreign_key_violation THEN NULL; END;
 INSERT INTO users(society_id,name,email,password_hash,role,flat_id)
 VALUES(a,'Demo','demo@example.test','disabled','resident',f) RETURNING id INTO u;
 INSERT INTO visits(society_id,flat_id,created_by,visitor_name,mobile,purpose,source,status,expected_at,expires_at)
 VALUES(a,f,u,'Test','+12025550101','Guest','walk_in','pending',now(),now()+interval '10 minutes') RETURNING id INTO v;
 BEGIN
  UPDATE visits SET status='inside' WHERE id=v;
  RAISE EXCEPTION 'missing timestamps accepted';
 EXCEPTION WHEN check_violation THEN NULL; END;
 UPDATE visits SET status='approved',decided_by=u,decided_at=now() WHERE id=v;
 UPDATE visits SET status='inside',entered_at=now() WHERE id=v;
 UPDATE visits SET status='exited',exited_at=now() WHERE id=v;
 BEGIN
  INSERT INTO complaints(society_id,flat_id,author_id,category,description,status)
  VALUES(a,f,u,'plumbing','Leaking pipe','resolved');
  RAISE EXCEPTION 'incomplete resolution accepted';
 EXCEPTION WHEN check_violation THEN NULL; END;
END $$;
ROLLBACK;
