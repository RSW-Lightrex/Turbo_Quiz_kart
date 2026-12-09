import bpy, bmesh, math, builtins, logging, os
from mathutils import Vector, Matrix
logging.disable(logging.INFO)
def lin(h): c=[int(h[i:i+2],16)/255 for i in (1,3,5)]; return [v/12.92 if v<=0.04045 else ((v+0.055)/1.055)**2.4 for v in c]
def M(name,col,rough=0.6,metal=0.0):
    m=bpy.data.materials.get(name) or bpy.data.materials.new(name); m.use_nodes=True
    b=next(n for n in m.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
    b.inputs['Base Color'].default_value=(*lin(col),1); b.inputs['Roughness'].default_value=rough; b.inputs['Metallic'].default_value=metal
    return m.name
HC=Vector((0,0.12,1.64))
class C:
    def __init__(s,name):
        s.name=name; s.col=bpy.data.collections.get('Ch'+name) or bpy.data.collections.new('Ch'+name)
        if s.col.name not in [c.name for c in bpy.context.scene.collection.children]: bpy.context.scene.collection.children.link(s.col)
        for o in list(s.col.objects): bpy.data.objects.remove(o)
        s.head_parts=set()
    def put(s,part,bm,mats,head=False):
        n=f'SK_{s.name}_{part}'; me=bpy.data.meshes.get(n+'_Mesh')
        if me: bpy.data.meshes.remove(me)
        me=bpy.data.meshes.new(n+'_Mesh'); bm.to_mesh(me); bm.free()
        o=bpy.data.objects.new(n,me); s.col.objects.link(o)
        for m in (mats if isinstance(mats,(list,tuple)) else [mats]): me.materials.append(bpy.data.materials[m])
        for p in me.polygons: p.use_smooth=True
        if head: s.head_parts.add(n)
        return o
    def apply(s,o):
        for md in list(o.modifiers):
            with bpy.context.temp_override(object=o,active_object=o): bpy.ops.object.modifier_apply(modifier=md.name)
        for p in o.data.polygons: p.use_smooth=True
        return o
    # --- primitives added into a bmesh (for one-skin voxel builds) ---
    @staticmethod
    def e(bm,c,r,rot=Matrix(),seg=(24,14)):
        g=bmesh.ops.create_uvsphere(bm,u_segments=seg[0],v_segments=seg[1],radius=1.0)
        bmesh.ops.transform(bm,matrix=Matrix.Translation(c)@rot.to_4x4()@Matrix.Diagonal((*r,1)),verts=g['verts'])
    @staticmethod
    def c(bm,a,b,ra,rb=None):
        rb=rb or ra; a,b=Vector(a),Vector(b); d=b-a
        q=Vector((0,0,1)).rotation_difference(d.normalized()).to_matrix().to_4x4()
        g=bmesh.ops.create_cone(bm,cap_ends=True,segments=20,radius1=ra,radius2=rb,depth=d.length)
        bmesh.ops.transform(bm,matrix=Matrix.Translation((a+b)/2)@q,verts=g['verts'])
        for p,r in ((a,ra),(b,rb)): C.e(bm,p,(r,r,r))
    def skin(s,part,build,mat,target,voxel=0.02,smooth=10,head=False):
        bm=bmesh.new(); build(bm); o=s.put(part,bm,mat,head)
        r=o.modifiers.new('R','REMESH'); r.mode='VOXEL'; r.voxel_size=voxel
        sm=o.modifiers.new('S','SMOOTH'); sm.factor=0.7; sm.iterations=smooth; s.apply(o)
        n=sum(len(p.vertices)-2 for p in o.data.polygons)
        if n>target:
            d=o.modifiers.new('D','DECIMATE'); d.ratio=target/n; s.apply(o)
        return o
    def ell(s,part,mat,c,r,rot=Matrix(),seg=(14,9),head=False):
        bm=bmesh.new(); C.e(bm,c,r,rot,seg); return s.put(part,bm,mat,head)
    def cone(s,part,mat,a,b,ra,rb=0.0,flat=1.0,seg=12,head=False,sub=1):
        a,b=Vector(a),Vector(b); d=b-a
        bm=bmesh.new(); bmesh.ops.create_cone(bm,cap_ends=True,segments=seg,radius1=ra,radius2=rb,depth=d.length)
        q=Vector((0,0,1)).rotation_difference(d.normalized()).to_matrix().to_4x4()
        bmesh.ops.transform(bm,matrix=Matrix.Translation((a+b)/2)@q@Matrix.Diagonal((1,flat,1,1)),verts=bm.verts)
        o=s.put(part,bm,mat,head)
        if sub: md=o.modifiers.new('S','SUBSURF'); md.levels=sub; s.apply(o)
        return o
    def lockp(s,part,pts,w0,mats,flat=0.4,n=8,colour=None,head=True,taper=True):
        bm=bmesh.new(); rings=[]; N=len(pts)
        for i,p in enumerate(pts):
            t=i/(N-1); d=(pts[min(i+1,N-1)]-pts[max(i-1,0)]).normalized()
            out=(p-Vector((0,0.12,p.z))); out.z=0; out=out.normalized() if out.length>1e-4 else Vector((0,-1,0))
            side=d.cross(out); side=side.normalized() if side.length>1e-4 else Vector((1,0,0)); up=side.cross(d).normalized()
            w=w0*(max(0.08,(1-t**2.2))**0.55 if taper else 1)
            rings.append([bm.verts.new(p+side*math.cos(2*math.pi*k/n)*w+up*math.sin(2*math.pi*k/n)*w*flat) for k in range(n)])
        for a,b in zip(rings,rings[1:]):
            for k in range(n): bm.faces.new((a[k],a[(k+1)%n],b[(k+1)%n],b[k]))
        for r,fl in ((rings[0],True),(rings[-1],False)):
            cc=bm.verts.new(sum((v.co for v in r),Vector())/n)
            for k in range(n): bm.faces.new((r[k],r[(k+1)%n],cc)[::-1] if fl else (r[k],r[(k+1)%n],cc))
        bmesh.ops.recalc_face_normals(bm,faces=bm.faces)
        o=s.put(part,bm,mats,head); md=o.modifiers.new('S','SUBSURF'); md.levels=1; s.apply(o)
        if colour:
            for p in o.data.polygons: p.material_index=colour(p.center)
        return o
    # --- shared seated body (one skin): torso, chest, arms to the wheel, thighs; size scales the torso ---
    def body(s,fur,belly=None,size=1.0,arm=None,extra=None,belly_r=(0.21,0.16,0.26)):
        def b(bm):
            C.e(bm,(0,0.18,1.0),(0.38*size,0.32*size,0.40)); C.e(bm,(0,0.13,1.2),(0.27*size,0.24*size,0.2))
            C.c(bm,(0,0.15,1.18),(0,0.15,1.36),0.15)
            for sg in (1,-1):
                C.c(bm,(sg*0.27*size,0.14,1.18),(sg*0.34,-0.12,1.04),0.1*size,0.09)
                C.c(bm,(sg*0.34,-0.12,1.04),(sg*0.21,-0.34,1.0),0.09,0.08)
                C.c(bm,(sg*0.13,0.22,0.86),(sg*0.17,-0.22,0.93),0.13,0.11)
            if extra: extra(bm)
        s.skin('Body',b,fur,2400,smooth=12)
        if belly: s.skin('Chest',lambda bm: C.e(bm,(0,-0.06-0.04*(size-1),1.04),belly_r),belly,450)
    def hands(s,glove,cuff=None):
        for sg,n in ((1,'R'),(-1,'L')):
            s.ell('Glove_'+n,glove,(sg*0.2,-0.38,1.0),(0.085,0.09,0.1))
            s.ell('Thumb_'+n,glove,(sg*0.155,-0.43,1.075),(0.042,0.078,0.042),Matrix.Rotation(-0.7,3,'X'))
            if cuff: s.cone('Cuff_'+n,cuff,(sg*0.244,-0.278,1.011),(sg*0.21,-0.33,1.0),0.1,0.1,seg=16,sub=0)
    def head(s,col,radii=(0.40,0.37,0.36),extra=None,target=1600):
        def b(bm):
            C.e(bm,HC,radii); C.e(bm,(0,0.12,1.38),(0.2,0.18,0.12))
            if extra: extra(bm)
        return s.skin('Head',b,col,target,voxel=0.018,head=True)
    def face(s,col,build,target=1100):
        return s.skin('Face',build,col,target,voxel=0.016,smooth=12,head=True)
    def eyes(s,iris,x=0.15,z=1.70,size=1.0,white='M_Paint_EyeWhite'):
        hd=bpy.data.objects[f'SK_{s.name}_Head']
        for sg,n in ((1,'R'),(-1,'L')):
            ok,loc,nor,_=hd.closest_point_on_mesh(Vector((sg*x,-0.6,z))); sy=loc.y
            s.ell('Eye_'+n,white,(sg*x,sy+0.004,z),(0.1*size,0.014,0.125*size),seg=(18,12),head=True)
            s.ell('Iris_'+n,iris,(sg*x,sy-0.006,z-0.015*size),(0.07*size,0.006,0.088*size),head=True)
            s.ell('Pupil_'+n,'M_Paint_Pupil',(sg*x,sy-0.01,z-0.015*size),(0.037*size,0.004,0.05*size),seg=(12,8),head=True)
            s.ell('Shine_'+n,'M_Paint_Shine',(sg*x+0.025*size,sy-0.013,z+0.03*size),(0.02*size,0.003,0.02*size),seg=(8,6),head=True)
            s.ell('Shine2_'+n,'M_Paint_Shine',(sg*x-0.016*size,sy-0.012,z-0.045*size),(0.01*size,0.003,0.01*size),seg=(8,6),head=True)
    def smile(s,y,z,w=0.095,mouth='M_Paint_Mouth',tongue='M_Paint_Tongue'):
        bm=bmesh.new(); C.e(bm,(0,y,z),(w,0.05,0.06),seg=(20,12))
        bmesh.ops.bisect_plane(bm,geom=bm.verts[:]+bm.edges[:]+bm.faces[:],plane_co=(0,0,z),plane_no=(0,0,1),clear_outer=True)
        bmesh.ops.contextual_create(bm,geom=[e for e in bm.edges if e.is_boundary])
        s.put('Mouth',bm,mouth,True)
        s.ell('Tongue',tongue,(0,y-0.012,z-0.035),(w*0.47,0.03,0.02),seg=(12,8),head=True)
    def export(s,key):
        A=r"C:\Users\Admin\Claude Code\kart-quiz\generated-assets\characters-batch"
        os.makedirs(A+'\\'+key,exist_ok=True)
        res={}
        for part,want in (('body',False),('head',True)):
            bpy.ops.object.select_all(action='DESELECT')
            for o in s.col.objects:
                if o.type=='MESH' and o.name.startswith('SK_') and ((o.name in s.head_parts)==want): o.hide_set(False); o.select_set(True)
            bpy.ops.export_scene.gltf(filepath=A+rf"\{key}\{key}-{part}_original.glb",use_selection=True,export_apply=False)
            bpy.ops.export_scene.gltf(filepath=A+rf"\{key}\{key}-{part}_final.glb",use_selection=True,export_apply=False,export_draco_mesh_compression_enable=True,export_draco_mesh_compression_level=6)
        bpy.ops.wm.save_mainfile()
        return sum(sum(len(p.vertices)-2 for p in o.data.polygons) for o in s.col.objects if o.type=='MESH')
    def hide(s):
        for o in s.col.objects: o.hide_set(True); o.hide_render=True
builtins.CB=C; builtins.CM=M
for n,c,r in [('M_Paint_EyeWhite','#ffffff',0.15),('M_Paint_Pupil','#0b0b0f',0.1),('M_Paint_Shine','#ffffff',0.05),('M_Paint_Mouth','#5a1a1a',0.4),('M_Paint_Tongue','#f472b6',0.35),('M_Paint_Nose','#1a1a1a',0.15)]: M(n,c,r)

from mathutils.bvhtree import BVHTree

def front_y(s,x,z):
    best=None; dg=bpy.context.evaluated_depsgraph_get()
    for part in ('Head','Face'):
        o=bpy.data.objects.get(f'SK_{s.name}_{part}')
        if not o: continue
        h=BVHTree.FromObject(o,dg).ray_cast(Vector((x,-3,z)),Vector((0,1,0)))
        if h[0] and (best is None or h[0].y<best): best=h[0].y
    return best if best is not None else -0.22
def eyes(s,iris,x=0.15,z=1.70,size=1.0,white='M_Paint_EyeWhite'):
    for sg,n in ((1,'R'),(-1,'L')):
        sy=front_y(s,sg*x,z)
        s.ell('Eye_'+n,white,(sg*x,sy+0.004,z),(0.1*size,0.014,0.125*size),seg=(18,12),head=True)
        s.ell('Iris_'+n,iris,(sg*x,sy-0.006,z-0.015*size),(0.07*size,0.006,0.088*size),head=True)
        s.ell('Pupil_'+n,'M_Paint_Pupil',(sg*x,sy-0.01,z-0.015*size),(0.037*size,0.004,0.05*size),seg=(12,8),head=True)
        s.ell('Shine_'+n,'M_Paint_Shine',(sg*x+0.025*size,sy-0.013,z+0.03*size),(0.02*size,0.003,0.02*size),seg=(8,6),head=True)
        s.ell('Shine2_'+n,'M_Paint_Shine',(sg*x-0.016*size,sy-0.012,z-0.045*size),(0.01*size,0.003,0.01*size),seg=(8,6),head=True)
C.eyes=eyes; C.front_y=front_y
print("char lib ok")
